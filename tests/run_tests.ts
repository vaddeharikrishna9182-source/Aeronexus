import assert from 'assert/strict';
import { getDb, resetSimulationsToBaseline } from '../server/store.ts';
import {
  applyWhatIfSimulation,
  classifyDelaySeverity,
  detectGateConflicts,
  evaluateBaggageImpact,
  evaluateCrewConstraints,
  evaluatePassengerImpact,
  findAlternativeGates,
} from '../server/engines/operationalEngines.ts';
import { RecoveryPlanOutputZodSchema } from '../server/schemas.ts';
import { hashPassword, verifyPassword } from '../server/auth.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    console.error(`FAIL  ${name}`);
    throw err;
  }
}

const db = getDb();

test('Expanded airport network includes HYD, BOM, VTZ, major Indian hubs, and flight corridor endpoints', () => {
  const codes = new Set(db.airports.map((a) => a.code));
  for (const required of ['HYD', 'BOM', 'VTZ', 'DEL', 'BLR', 'MAA', 'CCU', 'COK', 'DXB', 'LHR', 'SIN', 'DOH']) {
    assert.ok(codes.has(required), `Missing required airport ${required}`);
  }
  assert.ok(db.airports.length >= 40, `Expected >= 40 airports, got ${db.airports.length}`);
  for (const flight of db.flights) {
    assert.ok(codes.has(flight.originCode), `Origin ${flight.originCode} missing for ${flight.flightNumber}`);
    assert.ok(codes.has(flight.destinationCode), `Destination ${flight.destinationCode} missing for ${flight.flightNumber}`);
  }
});

test('Delay severity classification follows configured thresholds', () => {
  const th = db.settings.delayThresholds;
  assert.equal(classifyDelaySeverity(10, th), null);
  assert.equal(classifyDelaySeverity(20, th), 'LOW');
  assert.equal(classifyDelaySeverity(45, th), 'MEDIUM');
  assert.equal(classifyDelaySeverity(80, th), 'HIGH');
  assert.equal(classifyDelaySeverity(150, th), 'CRITICAL');
});

test('Password hashing uses salted scrypt and timing-safe verification', () => {
  const { hash, salt } = hashPassword('StrongPass!2026');
  assert.equal(verifyPassword('StrongPass!2026', salt, hash), true);
  assert.equal(verifyPassword('WrongPass', salt, hash), false);
});

test('Deterministic gate conflict engine catches unavailable gate assignment', () => {
  const flights = structuredClone(db.flights);
  const gates = structuredClone(db.gates);
  const target = flights.find((f) => f.id === 'FLT-HYD-102')!;
  const gate = gates.find((g) => g.id === target.gateId)!;
  gate.availabilityStatus = 'UNAVAILABLE';
  const conflicts = detectGateConflicts(flights, gates);
  assert.ok(conflicts.some((c) => c.gateId === gate.id && c.conflictingFlightIds.includes(target.id)));
});

test('Alternative gate engine only returns compatible available gates', () => {
  const flight = db.flights.find((f) => f.id === 'FLT-HYD-102')!;
  const alts = findAlternativeGates(flight, db.gates, db.flights);
  assert.ok(alts.every((g) => g.airportId === flight.airportId && g.aircraftCompatibility.includes(flight.aircraftType)));
});

test('Passenger impact engine detects missed connection risks on delayed flight', () => {
  const flight = db.flights.find((f) => f.id === 'FLT-HYD-102')!;
  const paxEval = evaluatePassengerImpact(flight, db.passengers, db.settings.connectionRiskThresholdMinutes);
  assert.equal(paxEval.totalAffected, 4);
  assert.ok(paxEval.missedConnectionRiskCount >= 1);
  assert.ok(paxEval.specialAssistanceCount >= 1);
});

test('Baggage impact engine flags transfer risks for delayed flights', () => {
  const flight = db.flights.find((f) => f.id === 'FLT-HYD-102')!;
  const bagEval = evaluateBaggageImpact(flight, db.baggage);
  assert.ok(bagEval.totalAffected >= 3);
  assert.ok(bagEval.atRiskCount >= 2);
});

test('Crew constraint engine catches duty-limit proximity and rest period deficit', () => {
  const warnings = evaluateCrewConstraints(db.crew, db.flights, db.settings.crewSimulationLimits);
  assert.ok(warnings.length >= 1);
});

test('What-if simulation creates isolated record and resets cleanly to baseline', () => {
  const clonedFlight = structuredClone(db.flights.find((f) => f.id === 'FLT-HYD-101')!);
  const origDelay = clonedFlight.delayMinutes;
  const dis = applyWhatIfSimulation({
    flight: clonedFlight,
    scenario: 'DELAY_60',
    airportCode: 'HYD',
    gates: structuredClone(db.gates),
    crew: structuredClone(db.crew),
    passengers: structuredClone(db.passengers),
    baggage: structuredClone(db.baggage),
    settings: db.settings,
  });
  assert.equal(clonedFlight.delayMinutes, origDelay + 60);
  assert.equal(dis.severity, 'HIGH');
  assert.equal(dis.isSimulated, true);
  resetSimulationsToBaseline();
  assert.equal(getDb().flights.find((f) => f.id === 'FLT-HYD-101')!.delayMinutes, origDelay);
});

test('Zod recovery plan schema rejects invalid payloads and accepts valid plans', () => {
  const invalid = RecoveryPlanOutputZodSchema.safeParse({ summary: 'too short' });
  assert.equal(invalid.success, false);

  const valid = RecoveryPlanOutputZodSchema.safeParse({
    summary: 'Flight AI 542 delayed 68 minutes with connection and crew duty mitigations.',
    impact_analysis: {
      flight_impact: ['+68 min departure delay'],
      passenger_impact: ['3 connecting passengers flagged'],
      gate_impact: ['Gate G02 occupancy extended'],
      baggage_impact: ['3 transfer bags held'],
      crew_impact: ['FO approaching 12h simulated duty cap'],
    },
    recommended_actions: [
      {
        action_id: 'ACT-001',
        priority: 'HIGH',
        department: 'PASSENGER',
        action: 'Notify affected connecting passengers.',
        reason: 'Connection margin fell below 45 min threshold.',
        requires_human_approval: true,
        status: 'PENDING_APPROVAL',
      },
    ],
    operational_risks: ['Missed BOM connection for 3 passengers'],
    assumptions: ['Crew duty cap of 12h is a simulation assumption'],
    missing_information: ['Confirmed alternative seat inventory'],
    human_approval_required: true,
  });
  assert.equal(valid.success, true);
});

console.log(`\nAll ${passed} AeroNexus verification tests passed.`);
