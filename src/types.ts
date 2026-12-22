export type PageId =
  | 'dashboard'
  | 'airports'
  | 'flights'
  | 'map'
  | 'disruptions'
  | 'agents'
  | 'recovery'
  | 'passengers'
  | 'gates'
  | 'baggage'
  | 'crew'
  | 'notifications'
  | 'reports'
  | 'audit'
  | 'settings';

export type UserRole = 'ADMIN' | 'OPERATOR' | 'VIEWER';

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AirportItem {
  id: string;
  code: string;
  icao: string;
  name: string;
  city: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  elevationFt: number;
  timezone: string;
  terminals: string[];
  runwayCount: number;
  operationalStatus: 'OPERATIONAL' | 'CONSTRAINED' | 'WEATHER_WATCH';
  stats?: {
    totalFlights: number;
    delayedFlights: number;
    cancelledFlights: number;
    activeDisruptions: number;
    availableGates: number;
    totalGates: number;
  };
}

export interface FlightItem {
  id: string;
  flightNumber: string;
  airline: string;
  aircraftType: string;
  aircraftRegistration: string | null;
  airportId: string;
  direction: 'DEPARTURE' | 'ARRIVAL';
  originCode: string;
  destinationCode: string;
  scheduledDeparture: string;
  estimatedDeparture: string;
  actualDeparture: string | null;
  scheduledArrival: string;
  estimatedArrival: string;
  actualArrival: string | null;
  status: string;
  delayMinutes: number;
  gateId: string | null;
  gateNumber: string | null;
  terminal: string | null;
  downstreamFlightId: string | null;
  isSimulated: boolean;
  dataSource: 'REAL' | 'SIMULATED';
  lastUpdated: string;
}

export interface PassengerItem {
  id: string;
  bookingReference: string;
  flightId: string;
  flightNumber: string;
  flightStatus: string;
  flightDelayMinutes: number;
  name: string;
  seatNumber: string;
  contactPhone: string;
  contactEmail: string;
  boardingStatus: string;
  connectionFlightId: string | null;
  connectionFlightNumber: string | null;
  connectionTimeMinutes: number | null;
  adjustedConnectionMinutes: number | null;
  connectionAtRisk: boolean;
  specialAssistance: string | null;
  rebookingEligible: boolean;
  checkedInAt: string | null;
  checkInToken: string | null;
  isSimulated: boolean;
}

export interface GateItem {
  id: string;
  airportId: string;
  airportCode: string;
  gateNumber: string;
  terminal: string;
  aircraftCompatibility: string[];
  availabilityStatus: 'AVAILABLE' | 'OCCUPIED' | 'MAINTENANCE' | 'UNAVAILABLE';
  currentFlightId: string | null;
  currentFlightNumber: string | null;
  currentFlightStatus: string | null;
  currentAircraftType: string | null;
  estimatedReleaseTime: string | null;
  hasConflict: boolean;
  conflictReason: string | null;
  isSimulated: boolean;
}

export interface BaggageItem {
  id: string;
  baggageTag: string;
  passengerId: string;
  passengerName: string;
  bookingReference: string;
  flightId: string;
  flightNumber: string;
  currentStatus: string;
  handlingLocation: string;
  connectionFlightId: string | null;
  transferRequired: boolean;
  atRisk: boolean;
  riskReason: string | null;
  weightKg: number;
  history: Array<{
    status: string;
    location: string;
    timestamp: string;
    note: string;
  }>;
}

export interface CrewItem {
  id: string;
  identifier: string;
  name: string;
  role: string;
  baseAirportId: string;
  baseAirportCode: string;
  assignedFlightId: string | null;
  assignedFlightNumber: string | null;
  availability: 'AVAILABLE' | 'ASSIGNED' | 'REST' | 'UNAVAILABLE';
  dutyHoursElapsed: number;
  maxDutyHoursLimit: number;
  restPeriodHours: number;
  minRestHoursRequired: number;
  qualifications: string[];
  hasDutyWarning: boolean;
  warningReason: string | null;
}

export interface DisruptionItem {
  id: string;
  flightId: string;
  flightNumber: string;
  airportId: string;
  airportCode: string;
  disruptionType: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  description: string;
  detectionTimestamp: string;
  evidenceSource: string;
  status: string;
  operationalImpact: string;
  isSimulated: boolean;
  simulationScenario: string | null;
  dataSource: 'REAL' | 'SIMULATED';
}

export interface AgentLogItem {
  id: string;
  executionId: string;
  agentName: string;
  sequenceOrder: number;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'SKIPPED';
  startTime: string;
  completionTime: string | null;
  durationMs: number | null;
  modelUsed: string | null;
  promptVersion: string;
  summary: string;
  inputMetadata: Record<string, unknown>;
  outputFindings: Record<string, unknown>;
  errorMessage: string | null;
}

export interface AgentRunItem {
  executionId: string;
  disruptionId: string;
  flightId: string;
  airportId: string;
  airportCode: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'SKIPPED';
  startedAt: string;
  completedAt: string | null;
  triggeredBy: string;
  recoveryId: string | null;
  errorMessage: string | null;
  dataSources: string[];
  logs: AgentLogItem[];
}

export interface RecoveryPlanItem {
  recovery_id: string;
  execution_id: string;
  disruption_id: string;
  flight_id: string;
  flight_number: string;
  airport_id: string;
  airport_code: string;
  disruption_type: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  summary: string;
  impact_analysis: {
    flight_impact: string[];
    passenger_impact: string[];
    gate_impact: string[];
    baggage_impact: string[];
    crew_impact: string[];
  };
  recommended_actions: Array<{
    action_id: string;
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    department: string;
    action: string;
    reason: string;
    requires_human_approval: boolean;
    status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  }>;
  operational_risks: string[];
  assumptions: string[];
  missing_information: string[];
  human_approval_required: boolean;
  ai_synthesis_status: 'COMPLETED' | 'FAILED_FALLBACK_DETERMINISTIC';
  ai_error: string | null;
  model_used: string | null;
  approval_status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'INCOMPLETE';
  approved_by: string | null;
  approved_at: string | null;
  approval_notes: string | null;
  is_simulated: boolean;
  created_at: string;
}

export interface WeatherItem {
  airportId: string;
  airportCode: string;
  status: 'AVAILABLE' | 'UNAVAILABLE';
  source: string;
  fetchedAt: string;
  isStale: boolean;
  temperatureC: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg: number | null;
  precipitationMm: number | null;
  visibilityMeters: number | null;
  conditionLabel: string;
  operationalRisk: 'LOW' | 'MODERATE' | 'HIGH';
  riskNotes: string[];
  forecastNext6Hours: Array<{
    time: string;
    temperatureC: number | null;
    windSpeedKmh: number | null;
    precipitationMm: number | null;
    conditionLabel: string;
  }>;
  errorMessage: string | null;
}

export interface TelemetryItem {
  airportId: string;
  airportCode: string;
  status: 'AVAILABLE' | 'EMPTY_AIRSPACE' | 'UNAVAILABLE';
  source: string;
  fetchedAt: string;
  lastSuccessfulSync: string | null;
  isStale: boolean;
  aircraftCount: number;
  aircraft: Array<{
    icao24: string;
    callsign: string | null;
    originCountry: string;
    latitude: number;
    longitude: number;
    altitudeMeters: number | null;
    velocityMs: number | null;
    headingDeg: number | null;
    onGround: boolean;
    lastContact: string;
  }>;
  boundingBox: { lamin: number; lomin: number; lamax: number; lomax: number };
  notice: string;
  errorMessage: string | null;
}

export interface NotificationItem {
  id: string;
  passengerId: string | null;
  bookingReference: string | null;
  flightId: string | null;
  flightNumber: string | null;
  recipientMasked: string;
  channel: string;
  templateName: string;
  messageBody: string;
  checkInUrl: string | null;
  provider: string;
  deliveryStatus: string;
  providerMessageSid: string | null;
  providerNote: string;
  createdAt: string;
  createdBy: string;
}

export interface AuditLogItem {
  id: string;
  timestamp: string;
  actorId: string | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  category: string;
  resourceType: string;
  resourceId: string | null;
  details: string;
  outcome: 'SUCCESS' | 'FAILURE' | 'WARNING';
}

export interface SettingsItem {
  delayThresholds: {
    lowMin: number;
    mediumMin: number;
    highMin: number;
    criticalMin: number;
  };
  crewSimulationLimits: {
    maxDutyHours: number;
    minRestHours: number;
  };
  connectionRiskThresholdMinutes: number;
  autoRefreshSeconds: number;
  geminiModelPrimary: string;
  geminiModelSecondary: string;
}
