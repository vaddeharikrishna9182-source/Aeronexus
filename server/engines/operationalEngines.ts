import type {
  BaggageRecord,
  CrewRecord,
  DisruptionRecord,
  DisruptionSeverity,
  FlightRecord,
  GateRecord,
  PassengerRecord,
  SystemSettings,
} from '../types.ts';
import { generateId } from '../store.ts';

export function classifyDelaySeverity(
  delayMinutes: number,
  thresholds: SystemSettings['delayThresholds'],
): DisruptionSeverity | null {
  if (delayMinutes >= thresholds.criticalMin) return 'CRITICAL';
  if (delayMinutes >= thresholds.highMin) return 'HIGH';
  if (delayMinutes >= thresholds.mediumMin) return 'MEDIUM';
  if (delayMinutes >= thresholds.lowMin) return 'LOW';
  return null;
}

export interface GateConflictReport {
  gateId: string;
  gateNumber: string;
  terminal: string;
  conflictingFlightIds: string[];
  reason: string;
}

/**
 * Deterministic gate conflict & compatibility engine.
 * Checks overlapping occupancy windows and aircraft type compatibility.
 */
export function detectGateConflicts(
  flights: FlightRecord[],
  gates: GateRecord[],
): GateConflictReport[] {
  const conflicts: GateConflictReport[] = [];

  for (const gate of gates) {
    const assigned = flights.filter(
      (f) => f.gateId === gate.id && f.status !== 'CANCELLED' && f.status !== 'LANDED',
    );

    // Check unavailable or maintenance gate still assigned to active flight
    if (
      (gate.availabilityStatus === 'MAINTENANCE' || gate.availabilityStatus === 'UNAVAILABLE') &&
      assigned.length > 0
    ) {
      conflicts.push({
        gateId: gate.id,
        gateNumber: gate.gateNumber,
        terminal: gate.terminal,
        conflictingFlightIds: assigned.map((f) => f.id),
        reason: `Gate ${gate.gateNumber} is marked ${gate.availabilityStatus} while assigned to ${assigned.map((f) => f.flightNumber).join(', ')}`,
      });
    }

    // Check aircraft compatibility
    for (const flight of assigned) {
      if (
        gate.aircraftCompatibility.length > 0 &&
        !gate.aircraftCompatibility.includes(flight.aircraftType)
      ) {
        conflicts.push({
          gateId: gate.id,
          gateNumber: gate.gateNumber,
          terminal: gate.terminal,
          conflictingFlightIds: [flight.id],
          reason: `Aircraft type ${flight.aircraftType} (${flight.flightNumber}) incompatible with Gate ${gate.gateNumber} (${gate.aircraftCompatibility.join('/')})`,
        });
      }
    }

    // Check pairwise time overlap (assuming 60-min turnaround window around estimated departure/arrival)
    for (let i = 0; i < assigned.length; i += 1) {
      for (let j = i + 1; j < assigned.length; j += 1) {
        const a = assigned[i];
        const b = assigned[j];
        const aAnchor = new Date(
          a.direction === 'DEPARTURE' ? a.estimatedDeparture : a.estimatedArrival,
        ).getTime();
        const bAnchor = new Date(
          b.direction === 'DEPARTURE' ? b.estimatedDeparture : b.estimatedArrival,
        ).getTime();
        const aStart = aAnchor - 45 * 60_000;
        const aEnd = aAnchor + 20 * 60_000;
        const bStart = bAnchor - 45 * 60_000;
        const bEnd = bAnchor + 20 * 60_000;

        if (aStart < bEnd && bStart < aEnd) {
          conflicts.push({
            gateId: gate.id,
            gateNumber: gate.gateNumber,
            terminal: gate.terminal,
            conflictingFlightIds: [a.id, b.id],
            reason: `Overlapping occupancy between ${a.flightNumber} and ${b.flightNumber} at Gate ${gate.gateNumber}`,
          });
        }
      }
    }
  }

  return conflicts;
}

export function findAlternativeGates(
  flight: FlightRecord,
  gates: GateRecord[],
  flights: FlightRecord[],
): GateRecord[] {
  const fAnchor = new Date(
    flight.direction === 'DEPARTURE' ? flight.estimatedDeparture : flight.estimatedArrival,
  ).getTime();
  const fStart = fAnchor - 45 * 60_000;
  const fEnd = fAnchor + 20 * 60_000;

  return gates.filter((g) => {
    if (g.airportId !== flight.airportId) return false;
    if (g.id === flight.gateId) return false;
    if (g.availabilityStatus === 'MAINTENANCE' || g.availabilityStatus === 'UNAVAILABLE') {
      return false;
    }
    if (
      g.aircraftCompatibility.length > 0 &&
      !g.aircraftCompatibility.includes(flight.aircraftType)
    ) {
      return false;
    }
    const overlap = flights.some((other) => {
      if (other.id === flight.id || other.gateId !== g.id) return false;
      if (other.status === 'CANCELLED' || other.status === 'LANDED') return false;
      const oAnchor = new Date(
        other.direction === 'DEPARTURE' ? other.estimatedDeparture : other.estimatedArrival,
      ).getTime();
      return fStart < oAnchor + 20 * 60_000 && oAnchor - 45 * 60_000 < fEnd;
    });
    return !overlap;
  });
}

export interface CrewWarningReport {
  crewId: string;
  identifier: string;
  name: string;
  flightId: string | null;
  reason: string;
  severity: 'WARNING' | 'CRITICAL';
}

/**
 * Deterministic crew duty-time, rest period, and qualification checks.
 * Uses configurable simulation assumptions — never claims statutory compliance.
 */
export function evaluateCrewConstraints(
  crewList: CrewRecord[],
  flights: FlightRecord[],
  limits: SystemSettings['crewSimulationLimits'],
): CrewWarningReport[] {
  const warnings: CrewWarningReport[] = [];

  for (const member of crewList) {
    const flight = member.assignedFlightId
      ? flights.find((f) => f.id === member.assignedFlightId)
      : undefined;

    if (member.availability === 'UNAVAILABLE' && flight && flight.status !== 'CANCELLED') {
      warnings.push({
        crewId: member.id,
        identifier: member.identifier,
        name: member.name,
        flightId: flight.id,
        reason: `Assigned crew member is marked UNAVAILABLE for ${flight.flightNumber}`,
        severity: 'CRITICAL',
      });
    }

    const projectedDuty = member.dutyHoursElapsed + (flight ? flight.delayMinutes / 60 : 0);
    if (projectedDuty >= limits.maxDutyHours) {
      warnings.push({
        crewId: member.id,
        identifier: member.identifier,
        name: member.name,
        flightId: flight?.id ?? null,
        reason: `Projected duty ${projectedDuty.toFixed(1)}h exceeds simulated limit of ${limits.maxDutyHours}h`,
        severity: 'CRITICAL',
      });
    } else if (projectedDuty >= limits.maxDutyHours - 1.5 && flight) {
      warnings.push({
        crewId: member.id,
        identifier: member.identifier,
        name: member.name,
        flightId: flight.id,
        reason: `Projected duty ${projectedDuty.toFixed(1)}h approaching simulated ${limits.maxDutyHours}h cap`,
        severity: 'WARNING',
      });
    }

    if (member.restPeriodHours < limits.minRestHours && flight) {
      warnings.push({
        crewId: member.id,
        identifier: member.identifier,
        name: member.name,
        flightId: flight.id,
        reason: `Rest period ${member.restPeriodHours.toFixed(1)}h below simulated ${limits.minRestHours}h requirement`,
        severity: 'CRITICAL',
      });
    }

    if (flight && !member.qualifications.includes(flight.aircraftType)) {
      warnings.push({
        crewId: member.id,
        identifier: member.identifier,
        name: member.name,
        flightId: flight.id,
        reason: `Crew qualification (${member.qualifications.join(', ')}) does not cover ${flight.aircraftType}`,
        severity: 'CRITICAL',
      });
    }
  }

  return warnings;
}

export function evaluatePassengerImpact(
  flight: FlightRecord,
  passengers: PassengerRecord[],
  connectionThresholdMin: number,
) {
  const affected = passengers.filter((p) => p.flightId === flight.id);
  const connecting = affected.filter((p) => p.connectionFlightId !== null);
  const missedConnectionRisks = connecting.filter((p) => {
    const baseWindow = p.connectionTimeMinutes ?? 60;
    const adjusted = baseWindow - flight.delayMinutes;
    return flight.status === 'CANCELLED' || flight.status === 'DIVERTED' || adjusted < connectionThresholdMin;
  });
  const specialAssistance = affected.filter((p) => p.specialAssistance !== null);
  const rebookingEligible = affected.filter((p) => p.rebookingEligible);

  return {
    totalAffected: affected.length,
    connectingCount: connecting.length,
    missedConnectionRiskCount: missedConnectionRisks.length,
    specialAssistanceCount: specialAssistance.length,
    rebookingEligibleCount: rebookingEligible.length,
    affectedPassengers: affected,
    missedConnectionPassengers: missedConnectionRisks,
    specialAssistancePassengers: specialAssistance,
  };
}

export function evaluateBaggageImpact(flight: FlightRecord, baggageList: BaggageRecord[]) {
  const affected = baggageList.filter((b) => b.flightId === flight.id);
  const transferBags = affected.filter((b) => b.transferRequired);
  const delayedOrException = affected.filter(
    (b) => b.currentStatus === 'Delayed' || b.currentStatus === 'Exception',
  );
  const atRisk = affected.filter(
    (b) =>
      b.atRisk ||
      flight.status === 'CANCELLED' ||
      flight.status === 'DIVERTED' ||
      (b.transferRequired && flight.delayMinutes >= 30),
  );

  return {
    totalAffected: affected.length,
    transferCount: transferBags.length,
    delayedOrExceptionCount: delayedOrException.length,
    atRiskCount: atRisk.length,
    bags: affected,
  };
}

export function syncFlightAndResourceRiskFlags(
  flights: FlightRecord[],
  gates: GateRecord[],
  crew: CrewRecord[],
  baggage: BaggageRecord[],
  settings: SystemSettings,
): {
  gateConflicts: GateConflictReport[];
  crewWarnings: CrewWarningReport[];
} {
  // Gate flags
  const gateConflicts = detectGateConflicts(flights, gates);
  for (const g of gates) {
    const related = gateConflicts.filter((c) => c.gateId === g.id);
    g.hasConflict = related.length > 0;
    g.conflictReason = related.length > 0 ? related[0].reason : null;
  }

  // Crew flags
  const crewWarnings = evaluateCrewConstraints(crew, flights, settings.crewSimulationLimits);
  for (const c of crew) {
    const related = crewWarnings.filter((w) => w.crewId === c.id);
    c.hasDutyWarning = related.length > 0;
    c.warningReason = related.length > 0 ? related[0].reason : null;
  }

  // Baggage flags
  for (const b of baggage) {
    const flt = flights.find((f) => f.id === b.flightId);
    if (!flt) continue;
    if (flt.status === 'CANCELLED') {
      b.atRisk = true;
      b.riskReason = `Associated flight ${flt.flightNumber} is cancelled; requires baggage pull or reroute`;
    } else if (flt.status === 'DIVERTED') {
      b.atRisk = true;
      b.riskReason = `Associated flight ${flt.flightNumber} is diverted; arrival reclaim reconciliation needed`;
    } else if (b.transferRequired && flt.delayMinutes >= 30) {
      b.atRisk = true;
      b.riskReason = `Transfer bag on ${flt.flightNumber} delayed ${flt.delayMinutes} min`;
    } else if (b.currentStatus === 'Exception' || b.currentStatus === 'Delayed') {
      b.atRisk = true;
    } else {
      b.atRisk = false;
      b.riskReason = null;
    }
  }

  return { gateConflicts, crewWarnings };
}

export function applyWhatIfSimulation(params: {
  flight: FlightRecord;
  scenario:
    | 'DELAY_30'
    | 'DELAY_60'
    | 'DELAY_90'
    | 'CANCELLATION'
    | 'DIVERSION'
    | 'SEVERE_WEATHER'
    | 'GATE_UNAVAILABLE'
    | 'CREW_UNAVAILABLE';
  airportCode: string;
  gates: GateRecord[];
  crew: CrewRecord[];
  passengers: PassengerRecord[];
  baggage: BaggageRecord[];
  settings: SystemSettings;
  notes?: string;
}): DisruptionRecord {
  const { flight, scenario, airportCode, gates, crew, passengers, baggage, settings, notes } =
    params;
  const now = new Date().toISOString();

  const shiftTime = (iso: string, mins: number) =>
    new Date(new Date(iso).getTime() + mins * 60_000).toISOString();

  let disruptionType: DisruptionRecord['disruptionType'] = 'FLIGHT_DELAY';
  let severity: DisruptionSeverity = 'MEDIUM';
  let description = '';
  let operationalImpact = '';

  switch (scenario) {
    case 'DELAY_30':
    case 'DELAY_60':
    case 'DELAY_90': {
      const added = scenario === 'DELAY_30' ? 30 : scenario === 'DELAY_60' ? 60 : 90;
      flight.delayMinutes += added;
      flight.estimatedDeparture = shiftTime(flight.estimatedDeparture, added);
      flight.estimatedArrival = shiftTime(flight.estimatedArrival, added);
      flight.status = 'DELAYED';
      flight.lastUpdated = now;
      flight.updatedAt = now;
      disruptionType = 'FLIGHT_DELAY';
      severity =
        classifyDelaySeverity(flight.delayMinutes, settings.delayThresholds) ?? 'LOW';
      description = `Simulated +${added} min delay on ${flight.flightNumber} (total delay ${flight.delayMinutes} min).`;
      break;
    }
    case 'CANCELLATION': {
      flight.status = 'CANCELLED';
      flight.lastUpdated = now;
      flight.updatedAt = now;
      disruptionType = 'FLIGHT_CANCELLATION';
      severity = 'CRITICAL';
      description = `Simulated flight cancellation for ${flight.flightNumber} (${flight.originCode} → ${flight.destinationCode}).`;
      break;
    }
    case 'DIVERSION': {
      flight.status = 'DIVERTED';
      flight.lastUpdated = now;
      flight.updatedAt = now;
      disruptionType = 'FLIGHT_DIVERSION';
      severity = 'CRITICAL';
      description = `Simulated diversion for ${flight.flightNumber} away from scheduled destination ${flight.destinationCode}.`;
      break;
    }
    case 'SEVERE_WEATHER': {
      flight.delayMinutes += 75;
      flight.estimatedDeparture = shiftTime(flight.estimatedDeparture, 75);
      flight.estimatedArrival = shiftTime(flight.estimatedArrival, 75);
      flight.status = 'DELAYED';
      flight.lastUpdated = now;
      flight.updatedAt = now;
      disruptionType = 'WEATHER_RISK';
      severity = 'HIGH';
      description = `Simulated severe weather operational watch affecting ${flight.flightNumber} (+75 min buffer applied).`;
      break;
    }
    case 'GATE_UNAVAILABLE': {
      const gate = gates.find((g) => g.id === flight.gateId);
      if (gate) {
        gate.availabilityStatus = 'UNAVAILABLE';
        gate.hasConflict = true;
        gate.conflictReason = `Simulated unavailability on Gate ${gate.gateNumber} while assigned to ${flight.flightNumber}`;
        gate.updatedAt = now;
      }
      disruptionType = 'GATE_CONFLICT';
      severity = 'HIGH';
      description = `Simulated gate unavailability for ${flight.flightNumber} (Gate ${flight.gateNumber ?? 'Unassigned'}).`;
      break;
    }
    case 'CREW_UNAVAILABLE': {
      const assignedCrew = crew.filter((c) => c.assignedFlightId === flight.id);
      if (assignedCrew.length > 0) {
        assignedCrew[0].availability = 'UNAVAILABLE';
        assignedCrew[0].hasDutyWarning = true;
        assignedCrew[0].warningReason = `Simulated unavailability reported for ${assignedCrew[0].name}`;
        assignedCrew[0].updatedAt = now;
      }
      disruptionType = 'CREW_UNAVAILABILITY';
      severity = 'HIGH';
      description = `Simulated crew unavailability affecting ${flight.flightNumber}.`;
      break;
    }
  }

  const paxImpact = evaluatePassengerImpact(
    flight,
    passengers,
    settings.connectionRiskThresholdMinutes,
  );
  const bagImpact = evaluateBaggageImpact(flight, baggage);
  operationalImpact = `${paxImpact.totalAffected} passengers affected (${paxImpact.missedConnectionRiskCount} connection risks), ${bagImpact.atRiskCount} baggage items flagged.${notes ? ` Operator note: ${notes}` : ''}`;

  return {
    id: generateId('SIM'),
    flightId: flight.id,
    flightNumber: flight.flightNumber,
    airportId: flight.airportId,
    airportCode,
    disruptionType,
    severity,
    description,
    detectionTimestamp: now,
    evidenceSource: `Manual What-If Simulation (${scenario})`,
    status: 'ACTIVE',
    operationalImpact,
    isSimulated: true,
    simulationScenario: scenario,
    dataSource: 'SIMULATED',
    createdAt: now,
    updatedAt: now,
  };
}
