import { Router } from 'express';
import crypto from 'crypto';
import QRCode from 'qrcode';
import {
  addAuditLog,
  generateId,
  getDb,
  resetSimulationsToBaseline,
  saveDb,
} from '../store.ts';
import {
  type AuthenticatedRequest,
  createSession,
  deleteSession,
  extractBearerToken,
  hashPassword,
  maskEmail,
  maskPhone,
  rateLimit,
  requireAuth,
  requireRole,
  toSafeUser,
  verifyPassword,
} from '../auth.ts';
import {
  AdminBootstrapSchema,
  CreateAirportSchema,
  CreateUserSchema,
  LoginSchema,
  NotificationSendSchema,
  RecoveryDecisionSchema,
  RegisterSchema,
  SimulateDisruptionSchema,
  UpdateSettingsSchema,
} from '../schemas.ts';
import {
  applyWhatIfSimulation,
  detectGateConflicts,
  evaluateBaggageImpact,
  evaluateCrewConstraints,
  evaluatePassengerImpact,
  findAlternativeGates,
  syncFlightAndResourceRiskFlags,
} from '../engines/operationalEngines.ts';
import { getAirportTelemetry, getAirportWeather } from '../services/externalApis.ts';
import { isGeminiConfigured, testGeminiConnection } from '../services/geminiService.ts';
import { isTwilioConfigured, sendWhatsAppMessage } from '../services/twilioService.ts';
import { startSixAgentWorkflow } from '../agents/pipeline.ts';

export const apiRouter = Router();

// ---------- HEALTH CHECK ----------
apiRouter.get('/health', (_req, res) => {
  const db = getDb();
  res.json({
    status: 'ok',
    service: 'AeroNexus API',
    timestamp: new Date().toISOString(),
    airportsConfigured: db.airports.length,
    integrations: {
      geminiConfigured: isGeminiConfigured(),
      twilioConfigured: isTwilioConfigured(),
      openSkyCredentialsConfigured: Boolean(
        process.env.OPENSKY_USERNAME && process.env.OPENSKY_PASSWORD,
      ),
      openMeteo: 'public-no-key-required',
    },
    adminInitialized: db.users.some((u) => u.role === 'ADMIN') || Boolean(process.env.ADMIN_PASSCODE),
  });
});

// ---------- AUTH BLUEPRINT (/api/auth) ----------
apiRouter.get('/auth/bootstrap-status', (_req, res) => {
  const db = getDb();
  const hasAdminUser = db.users.some((u) => u.role === 'ADMIN');
  res.json({
    needsAdminSetup: !hasAdminUser && !process.env.ADMIN_PASSCODE,
    userCount: db.users.length,
  });
});

apiRouter.post('/auth/bootstrap-admin', rateLimit(10, 60_000), (req, res) => {
  const db = getDb();
  if (db.users.some((u) => u.role === 'ADMIN') || process.env.ADMIN_PASSCODE) {
    res.status(409).json({
      error: 'Administrator account is already configured. Please sign in instead.',
    });
    return;
  }
  const parsed = AdminBootstrapSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid setup input.' });
    return;
  }
  const { name, email, password } = parsed.data;
  const { hash, salt } = hashPassword(password);
  const now = new Date().toISOString();
  const user = {
    id: generateId('USR'),
    email: email.toLowerCase(),
    name,
    role: 'ADMIN' as const,
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: now,
    lastLoginAt: now,
  };
  db.users.push(user);
  saveDb();

  const token = createSession(user);
  addAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: 'ADMIN',
    action: 'ADMIN_BOOTSTRAP_COMPLETE',
    category: 'AUTH',
    resourceType: 'USER',
    resourceId: user.id,
    details: 'Initial administrator account claimed and locked.',
    outcome: 'SUCCESS',
  });
  res.status(201).json({ token, user: toSafeUser(user) });
});

apiRouter.post('/auth/login', rateLimit(20, 60_000), (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email and password.' });
    return;
  }
  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  let user = db.users.find((u) => u.email === email);

  // If ADMIN_PASSCODE is configured and no ADMIN account exists yet, allow initial claim via login
  if (!user && !db.users.some((u) => u.role === 'ADMIN') && process.env.ADMIN_PASSCODE) {
    const provided = Buffer.from(parsed.data.password, 'utf-8');
    const configured = Buffer.from(process.env.ADMIN_PASSCODE, 'utf-8');
    if (provided.length === configured.length && crypto.timingSafeEqual(provided, configured)) {
      const { hash, salt } = hashPassword(parsed.data.password);
      const now = new Date().toISOString();
      user = {
        id: generateId('USR'),
        email,
        name: email.split('@')[0] || 'Administrator',
        role: 'ADMIN' as const,
        passwordHash: hash,
        passwordSalt: salt,
        createdAt: now,
        lastLoginAt: now,
      };
      db.users.push(user);
      saveDb();
      addAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        actorRole: 'ADMIN',
        action: 'ADMIN_PASSCODE_BOOTSTRAP',
        category: 'AUTH',
        resourceType: 'USER',
        resourceId: user.id,
        details: 'Administrator account initialized via configured ADMIN_PASSCODE.',
        outcome: 'SUCCESS',
      });
    }
  }

  if (!user || !verifyPassword(parsed.data.password, user.passwordSalt, user.passwordHash)) {
    addAuditLog({
      actorId: user?.id ?? null,
      actorEmail: email,
      actorRole: user?.role ?? 'VIEWER',
      action: 'LOGIN_FAILED',
      category: 'AUTH',
      resourceType: 'USER',
      resourceId: user?.id ?? null,
      details: 'Invalid email or password supplied.',
      outcome: 'FAILURE',
    });
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  user.lastLoginAt = new Date().toISOString();
  saveDb();
  const token = createSession(user);
  addAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'LOGIN_SUCCESS',
    category: 'AUTH',
    resourceType: 'USER',
    resourceId: user.id,
    details: `User signed in with role ${user.role}.`,
    outcome: 'SUCCESS',
  });
  res.json({ token, user: toSafeUser(user) });
});

apiRouter.post('/auth/register', rateLimit(10, 60_000), (req, res) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
    return;
  }
  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  if (db.users.some((u) => u.email === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const { hash, salt } = hashPassword(parsed.data.password);
  const now = new Date().toISOString();
  const user = {
    id: generateId('USR'),
    email,
    name: parsed.data.name,
    role: 'VIEWER' as const, // Self-registration always grants least-privilege VIEWER role
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: now,
    lastLoginAt: now,
  };
  db.users.push(user);
  saveDb();

  const token = createSession(user);
  addAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: 'VIEWER',
    action: 'USER_REGISTERED',
    category: 'AUTH',
    resourceType: 'USER',
    resourceId: user.id,
    details: 'New viewer account registered.',
    outcome: 'SUCCESS',
  });
  res.status(201).json({ token, user: toSafeUser(user) });
});

apiRouter.post('/auth/logout', (req, res) => {
  deleteSession(extractBearerToken(req));
  res.json({ ok: true });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.authUser!.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ user: toSafeUser(user) });
});

apiRouter.get('/auth/users', requireAuth, requireRole('ADMIN'), (_req, res) => {
  const db = getDb();
  res.json({ users: db.users.map(toSafeUser) });
});

apiRouter.post('/auth/users', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
  const parsed = CreateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid user data.' });
    return;
  }
  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  if (db.users.some((u) => u.email === email)) {
    res.status(409).json({ error: 'Email already exists.' });
    return;
  }
  const { hash, salt } = hashPassword(parsed.data.password);
  const now = new Date().toISOString();
  const newUser = {
    id: generateId('USR'),
    email,
    name: parsed.data.name,
    role: parsed.data.role,
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: now,
    lastLoginAt: null,
  };
  db.users.push(newUser);
  saveDb();

  addAuditLog({
    actorId: req.authUser!.userId,
    actorEmail: req.authUser!.email,
    actorRole: req.authUser!.role,
    action: 'USER_CREATED',
    category: 'SETTINGS',
    resourceType: 'USER',
    resourceId: newUser.id,
    details: `Created user ${newUser.email} with role ${newUser.role}.`,
    outcome: 'SUCCESS',
  });
  res.status(201).json({ user: toSafeUser(newUser) });
});

// Public demo QR check-in verification endpoint (no sensitive PII exposed)
apiRouter.get('/checkin/verify/:token', (req, res) => {
  const db = getDb();
  const pax = db.passengers.find((p) => p.checkInToken === req.params.token);
  if (!pax) {
    res.status(404).json({ error: 'Invalid or expired check-in token.' });
    return;
  }
  const flight = db.flights.find((f) => f.id === pax.flightId);
  res.json({
    valid: true,
    demoOnly: true,
    bookingReference: pax.bookingReference,
    boardingStatus: pax.boardingStatus,
    seatNumber: pax.seatNumber,
    flightNumber: flight?.flightNumber ?? 'Unknown',
    route: flight ? `${flight.originCode} → ${flight.destinationCode}` : 'Unknown',
    checkedInAt: pax.checkedInAt,
    notice: 'Demonstration QR check-in only — not connected to live airline DCS.',
  });
});

// Everything below requires authentication
apiRouter.use(requireAuth);

// ---------- AIRPORTS (/api/airports) ----------
apiRouter.get('/airports', (_req, res) => {
  const db = getDb();
  const enriched = db.airports.map((a) => {
    const flights = db.flights.filter((f) => f.airportId === a.id);
    const gates = db.gates.filter((g) => g.airportId === a.id);
    const disruptions = db.disruptions.filter((d) => d.airportId === a.id && d.status !== 'RESET' && d.status !== 'RESOLVED');
    return {
      ...a,
      stats: {
        totalFlights: flights.length,
        delayedFlights: flights.filter((f) => f.status === 'DELAYED').length,
        cancelledFlights: flights.filter((f) => f.status === 'CANCELLED').length,
        activeDisruptions: disruptions.length,
        availableGates: gates.filter((g) => g.availabilityStatus === 'AVAILABLE').length,
        totalGates: gates.length,
      },
    };
  });
  res.json({ airports: enriched });
});

apiRouter.get('/airports/:id', (req, res) => {
  const db = getDb();
  const airport = db.airports.find((a) => a.id === req.params.id || a.code === req.params.id.toUpperCase());
  if (!airport) {
    res.status(404).json({ error: 'Airport not found.' });
    return;
  }
  res.json({ airport });
});

apiRouter.post('/airports', requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
  const parsed = CreateAirportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid airport data.' });
    return;
  }
  const db = getDb();
  if (db.airports.some((a) => a.code === parsed.data.code)) {
    res.status(409).json({ error: `Airport code ${parsed.data.code} already exists.` });
    return;
  }
  const now = new Date().toISOString();
  const airport = {
    id: `APT-${parsed.data.code}`,
    ...parsed.data,
    operationalStatus: 'OPERATIONAL' as const,
    dataSource: 'REAL' as const,
    createdAt: now,
    updatedAt: now,
  };
  db.airports.push(airport);
  saveDb();

  addAuditLog({
    actorId: req.authUser!.userId,
    actorEmail: req.authUser!.email,
    actorRole: req.authUser!.role,
    action: 'AIRPORT_REGISTERED',
    category: 'DATA_SYNC',
    resourceType: 'AIRPORT',
    resourceId: airport.id,
    details: `Registered airport ${airport.code} — ${airport.name}.`,
    outcome: 'SUCCESS',
  });
  res.status(201).json({ airport });
});

apiRouter.get('/airports/:id/statistics', (req, res) => {
  const db = getDb();
  const airport = db.airports.find((a) => a.id === req.params.id || a.code === req.params.id.toUpperCase());
  if (!airport) {
    res.status(404).json({ error: 'Airport not found.' });
    return;
  }
  const flights = db.flights.filter((f) => f.airportId === airport.id);
  const flightIds = new Set(flights.map((f) => f.id));
  const gates = db.gates.filter((g) => g.airportId === airport.id);
  const crew = db.crew.filter((c) => c.baseAirportId === airport.id);
  const disruptions = db.disruptions.filter(
    (d) => d.airportId === airport.id && d.status !== 'RESET' && d.status !== 'RESOLVED',
  );
  const impactedFlightIds = new Set(disruptions.map((d) => d.flightId));
  const affectedPassengers = db.passengers.filter((p) => impactedFlightIds.has(p.flightId));
  const affectedBaggage = db.baggage.filter((b) => flightIds.has(b.flightId) && b.atRisk);

  res.json({
    airportId: airport.id,
    airportCode: airport.code,
    dataNotice: 'Operational schedules, manifests, gates, baggage, and crew are clearly labeled synthetic demonstration records.',
    totalFlights: flights.length,
    activeFlights: flights.filter((f) => ['BOARDING', 'IN_FLIGHT', 'DEPARTED', 'SCHEDULED'].includes(f.status)).length,
    delayedFlights: flights.filter((f) => f.status === 'DELAYED').length,
    cancelledFlights: flights.filter((f) => f.status === 'CANCELLED').length,
    divertedFlights: flights.filter((f) => f.status === 'DIVERTED').length,
    landedFlights: flights.filter((f) => f.status === 'LANDED').length,
    activeDisruptions: disruptions.length,
    affectedPassengers: affectedPassengers.length,
    atRiskBaggage: affectedBaggage.length,
    availableGates: gates.filter((g) => g.availabilityStatus === 'AVAILABLE').length,
    totalGates: gates.length,
    gateConflicts: gates.filter((g) => g.hasConflict).length,
    availableCrew: crew.filter((c) => c.availability === 'AVAILABLE').length,
    totalCrew: crew.length,
    crewWarnings: crew.filter((c) => c.hasDutyWarning).length,
  });
});

// ---------- DASHBOARD SUMMARY ----------
apiRouter.get('/dashboard/summary', (req, res) => {
  const db = getDb();
  const airportFilter = typeof req.query.airportId === 'string' && req.query.airportId !== 'ALL'
    ? req.query.airportId
    : null;

  const flights = airportFilter
    ? db.flights.filter((f) => f.airportId === airportFilter)
    : db.flights;
  const flightIds = new Set(flights.map((f) => f.id));
  const gates = airportFilter
    ? db.gates.filter((g) => g.airportId === airportFilter)
    : db.gates;
  const crew = airportFilter
    ? db.crew.filter((c) => c.baseAirportId === airportFilter)
    : db.crew;
  const disruptions = (airportFilter
    ? db.disruptions.filter((d) => d.airportId === airportFilter)
    : db.disruptions
  ).filter((d) => d.status !== 'RESET' && d.status !== 'RESOLVED');

  const impactedFlightIds = new Set(disruptions.map((d) => d.flightId));
  const affectedPassengers = db.passengers.filter((p) => impactedFlightIds.has(p.flightId)).length;

  const statusCounts: Record<string, number> = {};
  for (const f of flights) {
    statusCounts[f.status] = (statusCounts[f.status] || 0) + 1;
  }

  const severityCounts: Record<string, number> = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
  for (const d of disruptions) {
    severityCounts[d.severity] = (severityCounts[d.severity] || 0) + 1;
  }

  const recoveryPlans = airportFilter
    ? db.recoveryPlans.filter((r) => r.airport_id === airportFilter)
    : db.recoveryPlans;

  const agentRuns = airportFilter
    ? db.agentRuns.filter((r) => r.airportId === airportFilter)
    : db.agentRuns;

  res.json({
    timestamp: new Date().toISOString(),
    airportFilter: airportFilter ?? 'ALL',
    kpis: {
      totalFlights: flights.length,
      activeFlights: flights.filter((f) => ['SCHEDULED', 'BOARDING', 'IN_FLIGHT', 'DEPARTED'].includes(f.status)).length,
      delayedFlights: flights.filter((f) => f.status === 'DELAYED').length,
      cancelledFlights: flights.filter((f) => f.status === 'CANCELLED').length,
      activeDisruptions: disruptions.length,
      affectedPassengers,
      availableGates: gates.filter((g) => g.availabilityStatus === 'AVAILABLE').length,
      totalGates: gates.length,
      availableCrew: crew.filter((c) => c.availability === 'AVAILABLE').length,
      totalCrew: crew.length,
      atRiskBaggage: db.baggage.filter((b) => flightIds.has(b.flightId) && b.atRisk).length,
    },
    statusCounts,
    severityCounts,
    recentDisruptions: disruptions.slice(0, 6),
    recentAgentRuns: agentRuns.slice(0, 5),
    recoverySummary: {
      total: recoveryPlans.length,
      pendingApproval: recoveryPlans.filter((r) => r.approval_status === 'PENDING_APPROVAL').length,
      approved: recoveryPlans.filter((r) => r.approval_status === 'APPROVED').length,
      rejected: recoveryPlans.filter((r) => r.approval_status === 'REJECTED').length,
      incomplete: recoveryPlans.filter((r) => r.approval_status === 'INCOMPLETE').length,
    },
    delayByFlight: flights
      .filter((f) => f.delayMinutes > 0)
      .sort((a, b) => b.delayMinutes - a.delayMinutes)
      .slice(0, 8)
      .map((f) => ({ flightNumber: f.flightNumber, delayMinutes: f.delayMinutes })),
  });
});

// ---------- FLIGHTS (/api/flights) ----------
apiRouter.get('/flights', (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === 'string' && req.query.airportId !== 'ALL'
    ? req.query.airportId
    : null;
  const status = typeof req.query.status === 'string' && req.query.status !== 'ALL'
    ? req.query.status.toUpperCase()
    : null;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'scheduledDeparture';
  const sortDir = req.query.sortDir === 'desc' ? -1 : 1;
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));

  let list = [...db.flights];
  if (airportId) list = list.filter((f) => f.airportId === airportId);
  if (status) list = list.filter((f) => f.status === status);
  if (search) {
    list = list.filter(
      (f) =>
        f.flightNumber.toLowerCase().includes(search) ||
        f.airline.toLowerCase().includes(search) ||
        f.originCode.toLowerCase().includes(search) ||
        f.destinationCode.toLowerCase().includes(search) ||
        (f.aircraftRegistration ?? '').toLowerCase().includes(search),
    );
  }

  list.sort((a, b) => {
    if (sortBy === 'delayMinutes') return (a.delayMinutes - b.delayMinutes) * sortDir;
    if (sortBy === 'flightNumber') return a.flightNumber.localeCompare(b.flightNumber) * sortDir;
    if (sortBy === 'status') return a.status.localeCompare(b.status) * sortDir;
    return (
      (new Date(a.scheduledDeparture).getTime() - new Date(b.scheduledDeparture).getTime()) *
      sortDir
    );
  });

  const total = list.length;
  const start = (page - 1) * limit;
  const paged = list.slice(start, start + limit);

  res.json({
    flights: paged,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    lastUpdated: new Date().toISOString(),
  });
});

apiRouter.get('/flights/live', async (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === 'string' && req.query.airportId !== 'ALL'
    ? req.query.airportId
    : db.airports[0]?.id;
  const airport = db.airports.find((a) => a.id === airportId || a.code === airportId?.toUpperCase());
  if (!airport) {
    res.status(404).json({ error: 'Airport not found.' });
    return;
  }
  const telemetry = await getAirportTelemetry(airport);
  res.json({
    airport: { id: airport.id, code: airport.code, name: airport.name },
    telemetry,
  });
});

apiRouter.get('/flights/:id', (req, res) => {
  const db = getDb();
  const flight = db.flights.find((f) => f.id === req.params.id);
  if (!flight) {
    res.status(404).json({ error: 'Flight not found.' });
    return;
  }
  const paxEval = evaluatePassengerImpact(flight, db.passengers, db.settings.connectionRiskThresholdMinutes);
  const bagEval = evaluateBaggageImpact(flight, db.baggage);
  const assignedCrew = db.crew.filter((c) => c.assignedFlightId === flight.id);
  const gate = db.gates.find((g) => g.id === flight.gateId) ?? null;
  const alternativeGates = findAlternativeGates(flight, db.gates, db.flights);
  const disruptions = db.disruptions.filter((d) => d.flightId === flight.id);

  res.json({
    flight,
    gate,
    alternativeGates,
    passengerSummary: {
      total: paxEval.totalAffected,
      connecting: paxEval.connectingCount,
      missedConnectionRisk: paxEval.missedConnectionRiskCount,
      specialAssistance: paxEval.specialAssistanceCount,
    },
    baggageSummary: {
      total: bagEval.totalAffected,
      atRisk: bagEval.atRiskCount,
      transfer: bagEval.transferCount,
    },
    crew: assignedCrew,
    disruptions,
  });
});

// ---------- PASSENGERS (/api/passengers) ----------
apiRouter.get('/passengers', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const flightId = typeof req.query.flightId === 'string' && req.query.flightId !== 'ALL'
    ? req.query.flightId
    : null;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const isViewer = req.authUser!.role === 'VIEWER';

  let list = [...db.passengers];
  if (flightId) list = list.filter((p) => p.flightId === flightId);
  if (search) {
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(search) ||
        p.bookingReference.toLowerCase().includes(search) ||
        p.seatNumber.toLowerCase().includes(search),
    );
  }

  const enriched = list.map((p) => {
    const flight = db.flights.find((f) => f.id === p.flightId);
    const delayMin = flight?.delayMinutes ?? 0;
    const adjustedConn = p.connectionTimeMinutes !== null ? p.connectionTimeMinutes - delayMin : null;
    const connectionAtRisk =
      Boolean(p.connectionFlightId) &&
      (flight?.status === 'CANCELLED' ||
        flight?.status === 'DIVERTED' ||
        (adjustedConn !== null && adjustedConn < db.settings.connectionRiskThresholdMinutes));

    return {
      ...p,
      // Mask PII for least-privilege Viewer role
      contactEmail: isViewer ? maskEmail(p.contactEmail) : p.contactEmail,
      contactPhone: isViewer ? maskPhone(p.contactPhone) : p.contactPhone,
      flightNumber: flight?.flightNumber ?? 'Unknown',
      flightStatus: flight?.status ?? 'UNKNOWN',
      flightDelayMinutes: delayMin,
      adjustedConnectionMinutes: adjustedConn,
      connectionAtRisk,
    };
  });

  res.json({ passengers: enriched, piiMasked: isViewer });
});

// ---------- GATES (/api/gates) ----------
apiRouter.get('/gates', (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === 'string' && req.query.airportId !== 'ALL'
    ? req.query.airportId
    : null;
  syncFlightAndResourceRiskFlags(db.flights, db.gates, db.crew, db.baggage, db.settings);
  const gates = airportId ? db.gates.filter((g) => g.airportId === airportId) : db.gates;
  const conflicts = detectGateConflicts(db.flights, gates);

  const enriched = gates.map((g) => {
    const flight = g.currentFlightId ? db.flights.find((f) => f.id === g.currentFlightId) : null;
    const airport = db.airports.find((a) => a.id === g.airportId);
    return {
      ...g,
      airportCode: airport?.code ?? 'N/A',
      currentFlightNumber: flight?.flightNumber ?? null,
      currentFlightStatus: flight?.status ?? null,
      currentAircraftType: flight?.aircraftType ?? null,
    };
  });

  res.json({ gates: enriched, conflicts });
});

// ---------- BAGGAGE (/api/baggage) ----------
apiRouter.get('/baggage', (req, res) => {
  const db = getDb();
  const flightId = typeof req.query.flightId === 'string' && req.query.flightId !== 'ALL'
    ? req.query.flightId
    : null;
  syncFlightAndResourceRiskFlags(db.flights, db.gates, db.crew, db.baggage, db.settings);
  let list = [...db.baggage];
  if (flightId) list = list.filter((b) => b.flightId === flightId);

  const enriched = list.map((b) => {
    const flt = db.flights.find((f) => f.id === b.flightId);
    const pax = db.passengers.find((p) => p.id === b.passengerId);
    return {
      ...b,
      flightNumber: flt?.flightNumber ?? 'Unknown',
      passengerName: pax?.name ?? 'Unknown',
    };
  });

  res.json({ baggage: enriched });
});

// ---------- CREW (/api/crew) ----------
apiRouter.get('/crew', (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === 'string' && req.query.airportId !== 'ALL'
    ? req.query.airportId
    : null;
  syncFlightAndResourceRiskFlags(db.flights, db.gates, db.crew, db.baggage, db.settings);
  const list = airportId ? db.crew.filter((c) => c.baseAirportId === airportId) : db.crew;
  const warnings = evaluateCrewConstraints(list, db.flights, db.settings.crewSimulationLimits);

  const enriched = list.map((c) => {
    const flt = c.assignedFlightId ? db.flights.find((f) => f.id === c.assignedFlightId) : null;
    const airport = db.airports.find((a) => a.id === c.baseAirportId);
    return {
      ...c,
      baseAirportCode: airport?.code ?? 'N/A',
      assignedFlightNumber: flt?.flightNumber ?? null,
    };
  });

  res.json({
    crew: enriched,
    warnings,
    simulationAssumptions: db.settings.crewSimulationLimits,
  });
});

// ---------- DISRUPTIONS & SIMULATIONS (/api/disruptions) ----------
apiRouter.get('/disruptions', (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === 'string' && req.query.airportId !== 'ALL'
    ? req.query.airportId
    : null;
  const list = airportId
    ? db.disruptions.filter((d) => d.airportId === airportId)
    : db.disruptions;
  res.json({ disruptions: list });
});

apiRouter.post(
  '/disruptions/simulate',
  requireRole('ADMIN', 'OPERATOR'),
  (req: AuthenticatedRequest, res) => {
    const parsed = SimulateDisruptionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid simulation request.' });
      return;
    }
    const db = getDb();
    const flight = db.flights.find((f) => f.id === parsed.data.flightId);
    if (!flight) {
      res.status(404).json({ error: 'Selected flight not found.' });
      return;
    }
    const airport = db.airports.find((a) => a.id === flight.airportId);

    const disruption = applyWhatIfSimulation({
      flight,
      scenario: parsed.data.scenario,
      airportCode: airport?.code ?? 'N/A',
      gates: db.gates,
      crew: db.crew,
      passengers: db.passengers,
      baggage: db.baggage,
      settings: db.settings,
      notes: parsed.data.notes,
    });

    syncFlightAndResourceRiskFlags(db.flights, db.gates, db.crew, db.baggage, db.settings);
    db.disruptions.unshift(disruption);
    saveDb();

    addAuditLog({
      actorId: req.authUser!.userId,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'DISRUPTION_SIMULATED',
      category: 'SIMULATION',
      resourceType: 'DISRUPTION',
      resourceId: disruption.id,
      details: `Simulated ${parsed.data.scenario} on ${flight.flightNumber} (${airport?.code ?? ''}).`,
      outcome: 'SUCCESS',
    });

    res.status(201).json({ disruption, flight });
  },
);

apiRouter.post(
  '/disruptions/:id/reset',
  requireRole('ADMIN', 'OPERATOR'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const target = db.disruptions.find((d) => d.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Disruption not found.' });
      return;
    }
    const result = resetSimulationsToBaseline();
    addAuditLog({
      actorId: req.authUser!.userId,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'SIMULATION_RESET',
      category: 'SIMULATION',
      resourceType: 'SYSTEM',
      resourceId: req.params.id,
      details: `Reset digital twin back to baseline (${result.clearedSimulations} simulated disruption(s) cleared).`,
      outcome: 'SUCCESS',
    });
    res.json({ ok: true, ...result });
  },
);

apiRouter.post(
  '/disruptions/reset-all',
  requireRole('ADMIN', 'OPERATOR'),
  (req: AuthenticatedRequest, res) => {
    const result = resetSimulationsToBaseline();
    addAuditLog({
      actorId: req.authUser!.userId,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'SIMULATION_RESET_ALL',
      category: 'SIMULATION',
      resourceType: 'SYSTEM',
      resourceId: 'BASELINE',
      details: `Restored all flights/gates/crew/baggage to baseline (${result.clearedSimulations} simulations cleared).`,
      outcome: 'SUCCESS',
    });
    res.json({ ok: true, ...result });
  },
);

// ---------- WEATHER & TELEMETRY (/api/weather, /api/telemetry) ----------
apiRouter.get('/weather/:airportId', async (req, res) => {
  const db = getDb();
  const airport = db.airports.find(
    (a) => a.id === req.params.airportId || a.code === req.params.airportId.toUpperCase(),
  );
  if (!airport) {
    res.status(404).json({ error: 'Airport not found.' });
    return;
  }
  const weather = await getAirportWeather(airport);
  res.json({ weather });
});

apiRouter.get('/telemetry/:airportId', async (req, res) => {
  const db = getDb();
  const airport = db.airports.find(
    (a) => a.id === req.params.airportId || a.code === req.params.airportId.toUpperCase(),
  );
  if (!airport) {
    res.status(404).json({ error: 'Airport not found.' });
    return;
  }
  const telemetry = await getAirportTelemetry(airport);
  res.json({ telemetry });
});

// ---------- AI AGENTS (/api/agents) ----------
apiRouter.get('/agents/runs', (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === 'string' && req.query.airportId !== 'ALL'
    ? req.query.airportId
    : null;
  const runs = airportId
    ? db.agentRuns.filter((r) => r.airportId === airportId)
    : db.agentRuns;
  res.json({ runs });
});

apiRouter.post(
  '/agents/execute/:disruptionId',
  requireRole('ADMIN', 'OPERATOR'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const run = await startSixAgentWorkflow(req.params.disruptionId, req.authUser!.email);
      res.status(202).json({ run });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Unable to start agent workflow.' });
    }
  },
);

apiRouter.get('/agents/status/:executionId', (req, res) => {
  const db = getDb();
  const run = db.agentRuns.find((r) => r.executionId === req.params.executionId);
  if (!run) {
    res.status(404).json({ error: 'Agent execution run not found.' });
    return;
  }
  res.json({ run });
});

apiRouter.get('/agents/logs/:executionId', (req, res) => {
  const db = getDb();
  const run = db.agentRuns.find((r) => r.executionId === req.params.executionId);
  if (!run) {
    res.status(404).json({ error: 'Agent execution run not found.' });
    return;
  }
  res.json({ executionId: run.executionId, status: run.status, logs: run.logs });
});

apiRouter.post('/agents/test-gemini', requireRole('ADMIN', 'OPERATOR'), async (_req, res) => {
  const db = getDb();
  const result = await testGeminiConnection(db.settings.geminiModelPrimary);
  res.json(result);
});

// ---------- RECOVERY PLANS (/api/recovery) ----------
apiRouter.get('/recovery', (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === 'string' && req.query.airportId !== 'ALL'
    ? req.query.airportId
    : null;
  const plans = airportId
    ? db.recoveryPlans.filter((p) => p.airport_id === airportId)
    : db.recoveryPlans;
  res.json({ plans });
});

apiRouter.get('/recovery/flight/:flightId', (req, res) => {
  const db = getDb();
  const plans = db.recoveryPlans.filter((p) => p.flight_id === req.params.flightId);
  res.json({ plans });
});

apiRouter.get('/recovery/:recoveryId', (req, res) => {
  const db = getDb();
  const plan = db.recoveryPlans.find((p) => p.recovery_id === req.params.recoveryId);
  if (!plan) {
    res.status(404).json({ error: 'Recovery plan not found.' });
    return;
  }
  res.json({ plan });
});

apiRouter.post(
  '/recovery/:recoveryId/approve',
  requireRole('ADMIN', 'OPERATOR'),
  (req: AuthenticatedRequest, res) => {
    const parsed = RecoveryDecisionSchema.safeParse(req.body ?? {});
    const db = getDb();
    const plan = db.recoveryPlans.find((p) => p.recovery_id === req.params.recoveryId);
    if (!plan) {
      res.status(404).json({ error: 'Recovery plan not found.' });
      return;
    }
    const now = new Date().toISOString();
    plan.approval_status = 'APPROVED';
    plan.approved_by = req.authUser!.email;
    plan.approved_at = now;
    plan.approval_notes = parsed.success ? parsed.data.notes ?? null : null;
    plan.updated_at = now;
    for (const act of plan.recommended_actions) {
      act.status = 'APPROVED';
    }
    const disruption = db.disruptions.find((d) => d.id === plan.disruption_id);
    if (disruption) {
      disruption.status = 'RESOLVED';
      disruption.updatedAt = now;
    }
    saveDb();

    addAuditLog({
      actorId: req.authUser!.userId,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'RECOVERY_PLAN_APPROVED',
      category: 'RECOVERY',
      resourceType: 'RECOVERY_PLAN',
      resourceId: plan.recovery_id,
      details: `Approved recovery plan ${plan.recovery_id} for ${plan.flight_number}.${plan.approval_notes ? ` Notes: ${plan.approval_notes}` : ''}`,
      outcome: 'SUCCESS',
    });
    res.json({ plan });
  },
);

apiRouter.post(
  '/recovery/:recoveryId/reject',
  requireRole('ADMIN', 'OPERATOR'),
  (req: AuthenticatedRequest, res) => {
    const parsed = RecoveryDecisionSchema.safeParse(req.body ?? {});
    const db = getDb();
    const plan = db.recoveryPlans.find((p) => p.recovery_id === req.params.recoveryId);
    if (!plan) {
      res.status(404).json({ error: 'Recovery plan not found.' });
      return;
    }
    const now = new Date().toISOString();
    plan.approval_status = 'REJECTED';
    plan.approved_by = req.authUser!.email;
    plan.approved_at = now;
    plan.approval_notes = parsed.success ? parsed.data.notes ?? null : null;
    plan.updated_at = now;
    for (const act of plan.recommended_actions) {
      act.status = 'REJECTED';
    }
    saveDb();

    addAuditLog({
      actorId: req.authUser!.userId,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'RECOVERY_PLAN_REJECTED',
      category: 'RECOVERY',
      resourceType: 'RECOVERY_PLAN',
      resourceId: plan.recovery_id,
      details: `Rejected recovery plan ${plan.recovery_id} for ${plan.flight_number}.${plan.approval_notes ? ` Notes: ${plan.approval_notes}` : ''}`,
      outcome: 'WARNING',
    });
    res.json({ plan });
  },
);

// ---------- NOTIFICATIONS & QR CHECK-IN (/api/notifications, /api/checkin) ----------
apiRouter.get('/notifications', (_req, res) => {
  const db = getDb();
  res.json({
    twilioConfigured: isTwilioConfigured(),
    notifications: db.notifications,
  });
});

apiRouter.post(
  '/notifications/send',
  requireRole('ADMIN', 'OPERATOR'),
  async (req: AuthenticatedRequest, res) => {
    const parsed = NotificationSendSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid notification request.' });
      return;
    }
    const db = getDb();
    const pax = parsed.data.passengerId
      ? db.passengers.find((p) => p.id === parsed.data.passengerId)
      : undefined;
    const flt = parsed.data.flightId
      ? db.flights.find((f) => f.id === parsed.data.flightId)
      : pax
        ? db.flights.find((f) => f.id === pax.flightId)
        : undefined;

    let checkInUrl: string | null = null;
    if (parsed.data.includeCheckInLink && pax) {
      if (!pax.checkInToken) {
        pax.checkInToken = `CHK-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
        saveDb();
      }
      const baseUrl = (process.env.APP_URL || '').replace(/\/$/, '');
      checkInUrl = baseUrl
        ? `${baseUrl}/?checkin=${encodeURIComponent(pax.checkInToken)}`
        : `/?checkin=${encodeURIComponent(pax.checkInToken)}`;
    }

    const fullMessage = checkInUrl
      ? `${parsed.data.messageBody}\nDemo Check-In: ${checkInUrl}`
      : parsed.data.messageBody;

    const recipientPhone = pax?.contactPhone || '';
    const outcome = recipientPhone
      ? await sendWhatsAppMessage(recipientPhone, fullMessage)
      : {
          configured: isTwilioConfigured(),
          deliveryStatus: 'NOT_CONFIGURED' as const,
          providerMessageSid: null,
          providerNote: 'No passenger phone selected; saved as internal operational advisory.',
        };

    const record = {
      id: generateId('NTF'),
      passengerId: pax?.id ?? null,
      bookingReference: pax?.bookingReference ?? null,
      flightId: flt?.id ?? null,
      flightNumber: flt?.flightNumber ?? null,
      recipientMasked: recipientPhone ? maskPhone(recipientPhone) : 'Operational Log',
      channel: 'WHATSAPP' as const,
      templateName: parsed.data.templateName,
      messageBody: fullMessage,
      checkInUrl,
      provider: outcome.configured ? ('TWILIO_WHATSAPP' as const) : ('INTERNAL_LOG' as const),
      deliveryStatus: outcome.deliveryStatus,
      providerMessageSid: outcome.providerMessageSid,
      providerNote: outcome.providerNote,
      createdAt: new Date().toISOString(),
      createdBy: req.authUser!.email,
    };

    db.notifications.unshift(record);
    saveDb();

    addAuditLog({
      actorId: req.authUser!.userId,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'NOTIFICATION_DISPATCHED',
      category: 'NOTIFICATION',
      resourceType: 'NOTIFICATION',
      resourceId: record.id,
      details: `Template ${record.templateName} status: ${record.deliveryStatus}.`,
      outcome: outcome.deliveryStatus === 'FAILED' ? 'FAILURE' : 'SUCCESS',
    });

    res.status(201).json({ notification: record });
  },
);

apiRouter.post(
  '/checkin/generate/:passengerId',
  requireRole('ADMIN', 'OPERATOR'),
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const pax = db.passengers.find((p) => p.id === req.params.passengerId);
    if (!pax) {
      res.status(404).json({ error: 'Passenger not found.' });
      return;
    }
    if (!pax.checkInToken) {
      pax.checkInToken = `CHK-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      pax.updatedAt = new Date().toISOString();
      saveDb();
    }
    const flight = db.flights.find((f) => f.id === pax.flightId);
    const baseUrl = (process.env.APP_URL || '').replace(/\/$/, '');
    const checkInLink = baseUrl
      ? `${baseUrl}/api/checkin/verify/${encodeURIComponent(pax.checkInToken)}`
      : `/api/checkin/verify/${encodeURIComponent(pax.checkInToken)}`;
    const qrDataUrl = await QRCode.toDataURL(
      JSON.stringify({
        demoOnly: true,
        bookingReference: pax.bookingReference,
        flightNumber: flight?.flightNumber ?? 'N/A',
        token: pax.checkInToken,
      }),
      { width: 240, margin: 1, color: { dark: '#080D18', light: '#FFFFFF' } },
    );

    addAuditLog({
      actorId: req.authUser!.userId,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'QR_CHECKIN_GENERATED',
      category: 'CHECKIN',
      resourceType: 'PASSENGER',
      resourceId: pax.id,
      details: `Generated demo QR check-in code for ${pax.bookingReference}.`,
      outcome: 'SUCCESS',
    });

    res.json({
      demoOnly: true,
      bookingReference: pax.bookingReference,
      token: pax.checkInToken,
      verifyUrl: checkInLink,
      qrDataUrl,
      boardingStatus: pax.boardingStatus,
      flightNumber: flight?.flightNumber ?? 'N/A',
    });
  },
);

// ---------- REPORTS & ANALYTICS (/api/reports) ----------
apiRouter.get('/reports/analytics', (req, res) => {
  const db = getDb();
  const airportId = typeof req.query.airportId === 'string' && req.query.airportId !== 'ALL'
    ? req.query.airportId
    : null;

  const flights = airportId ? db.flights.filter((f) => f.airportId === airportId) : db.flights;
  const disruptions = airportId
    ? db.disruptions.filter((d) => d.airportId === airportId)
    : db.disruptions;
  const gates = airportId ? db.gates.filter((g) => g.airportId === airportId) : db.gates;
  const runs = airportId ? db.agentRuns.filter((r) => r.airportId === airportId) : db.agentRuns;
  const plans = airportId ? db.recoveryPlans.filter((p) => p.airport_id === airportId) : db.recoveryPlans;

  const disruptionByType: Record<string, number> = {};
  for (const d of disruptions) {
    disruptionByType[d.disruptionType] = (disruptionByType[d.disruptionType] || 0) + 1;
  }

  const airportPerformance = db.airports.map((a) => {
    const af = db.flights.filter((f) => f.airportId === a.id);
    const delayed = af.filter((f) => f.status === 'DELAYED').length;
    const avgDelay = af.length > 0 ? Math.round(af.reduce((acc, f) => acc + f.delayMinutes, 0) / af.length) : 0;
    return {
      code: a.code,
      totalFlights: af.length,
      delayedFlights: delayed,
      onTimeFlights: Math.max(0, af.length - delayed - af.filter((f) => f.status === 'CANCELLED').length),
      avgDelayMinutes: avgDelay,
    };
  });

  const agentTimings: Record<string, { sumMs: number; count: number }> = {};
  for (const run of runs) {
    for (const log of run.logs) {
      if (typeof log.durationMs === 'number') {
        agentTimings[log.agentName] = agentTimings[log.agentName] || { sumMs: 0, count: 0 };
        agentTimings[log.agentName].sumMs += log.durationMs;
        agentTimings[log.agentName].count += 1;
      }
    }
  }

  res.json({
    generatedAt: new Date().toISOString(),
    airportPerformance,
    disruptionByType,
    gateUtilization: {
      occupied: gates.filter((g) => g.availabilityStatus === 'OCCUPIED').length,
      available: gates.filter((g) => g.availabilityStatus === 'AVAILABLE').length,
      maintenance: gates.filter((g) => g.availabilityStatus === 'MAINTENANCE').length,
      unavailable: gates.filter((g) => g.availabilityStatus === 'UNAVAILABLE').length,
    },
    recoveryOutcomes: {
      pending: plans.filter((p) => p.approval_status === 'PENDING_APPROVAL').length,
      approved: plans.filter((p) => p.approval_status === 'APPROVED').length,
      rejected: plans.filter((p) => p.approval_status === 'REJECTED').length,
      incomplete: plans.filter((p) => p.approval_status === 'INCOMPLETE').length,
    },
    agentAvgDurationMs: Object.entries(agentTimings).map(([agent, stats]) => ({
      agent,
      avgMs: Math.round(stats.sumMs / stats.count),
      runs: stats.count,
    })),
    delayDistribution: flights.map((f) => ({
      flightNumber: f.flightNumber,
      airportId: f.airportId,
      delayMinutes: f.delayMinutes,
      status: f.status,
    })),
    totalAgentRuns: runs.length,
  });
});

// ---------- AUDIT LOGS (/api/audit-logs) ----------
apiRouter.get('/audit-logs', (req, res) => {
  const db = getDb();
  const category = typeof req.query.category === 'string' && req.query.category !== 'ALL'
    ? req.query.category
    : null;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  let logs = [...db.auditLogs];
  if (category) logs = logs.filter((l) => l.category === category);
  if (search) {
    logs = logs.filter(
      (l) =>
        l.action.toLowerCase().includes(search) ||
        l.details.toLowerCase().includes(search) ||
        l.actorEmail.toLowerCase().includes(search),
    );
  }
  res.json({ logs: logs.slice(0, 200) });
});

// ---------- SETTINGS (/api/settings) ----------
apiRouter.get('/settings', (_req, res) => {
  const db = getDb();
  res.json({
    settings: db.settings,
    integrations: {
      geminiConfigured: isGeminiConfigured(),
      twilioConfigured: isTwilioConfigured(),
      openSkyAuthConfigured: Boolean(process.env.OPENSKY_USERNAME && process.env.OPENSKY_PASSWORD),
      openMeteoStatus: 'PUBLIC_ENDPOINT',
    },
  });
});

apiRouter.put('/settings', requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
  const parsed = UpdateSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings payload.' });
    return;
  }
  const db = getDb();
  db.settings = {
    ...db.settings,
    ...parsed.data,
    delayThresholds: parsed.data.delayThresholds ?? db.settings.delayThresholds,
    crewSimulationLimits: parsed.data.crewSimulationLimits ?? db.settings.crewSimulationLimits,
  };
  syncFlightAndResourceRiskFlags(db.flights, db.gates, db.crew, db.baggage, db.settings);
  saveDb();

  addAuditLog({
    actorId: req.authUser!.userId,
    actorEmail: req.authUser!.email,
    actorRole: req.authUser!.role,
    action: 'SETTINGS_UPDATED',
    category: 'SETTINGS',
    resourceType: 'SYSTEM',
    resourceId: 'SETTINGS',
    details: 'Updated AeroNexus operational thresholds and refresh configuration.',
    outcome: 'SUCCESS',
  });
  res.json({ settings: db.settings });
});
