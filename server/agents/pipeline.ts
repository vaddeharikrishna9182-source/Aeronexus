import type {
  AgentExecutionLog,
  AgentName,
  AgentWorkflowRun,
  DisruptionRecord,
  RecoveryPlanRecord,
} from '../types.ts';
import { addAuditLog, generateId, getDb, saveDb } from '../store.ts';
import {
  classifyDelaySeverity,
  detectGateConflicts,
  evaluateBaggageImpact,
  evaluateCrewConstraints,
  evaluatePassengerImpact,
  findAlternativeGates,
} from '../engines/operationalEngines.ts';
import { getAirportWeather } from '../services/externalApis.ts';
import { generateStructuredJson } from '../services/geminiService.ts';
import { AgentNarrativeOutputZodSchema, RecoveryPlanOutputZodSchema } from '../schemas.ts';

const PROMPT_VERSION = 'v1.0';

const NARRATIVE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    executive_summary: { type: 'string' },
    key_findings: { type: 'array', items: { type: 'string' } },
    recommendations: { type: 'array', items: { type: 'string' } },
    risk_notes: { type: 'array', items: { type: 'string' } },
  },
  required: ['executive_summary', 'key_findings', 'recommendations', 'risk_notes'],
};

const RECOVERY_JSON_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    impact_analysis: {
      type: 'object',
      properties: {
        flight_impact: { type: 'array', items: { type: 'string' } },
        passenger_impact: { type: 'array', items: { type: 'string' } },
        gate_impact: { type: 'array', items: { type: 'string' } },
        baggage_impact: { type: 'array', items: { type: 'string' } },
        crew_impact: { type: 'array', items: { type: 'string' } },
      },
      required: [
        'flight_impact',
        'passenger_impact',
        'gate_impact',
        'baggage_impact',
        'crew_impact',
      ],
    },
    recommended_actions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          action_id: { type: 'string' },
          priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] },
          department: {
            type: 'string',
            enum: ['FLIGHT_OPS', 'PASSENGER', 'GATE', 'BAGGAGE', 'CREW', 'SECURITY'],
          },
          action: { type: 'string' },
          reason: { type: 'string' },
          requires_human_approval: { type: 'boolean' },
          status: { type: 'string', enum: ['PENDING_APPROVAL'] },
        },
        required: [
          'action_id',
          'priority',
          'department',
          'action',
          'reason',
          'requires_human_approval',
          'status',
        ],
      },
    },
    operational_risks: { type: 'array', items: { type: 'string' } },
    assumptions: { type: 'array', items: { type: 'string' } },
    missing_information: { type: 'array', items: { type: 'string' } },
    human_approval_required: { type: 'boolean' },
  },
  required: [
    'summary',
    'impact_analysis',
    'recommended_actions',
    'operational_risks',
    'assumptions',
    'missing_information',
    'human_approval_required',
  ],
};

function createInitialLog(
  executionId: string,
  agentName: AgentName,
  sequenceOrder: number,
): AgentExecutionLog {
  return {
    id: generateId('LOG'),
    executionId,
    agentName,
    sequenceOrder,
    status: 'PENDING',
    startTime: new Date().toISOString(),
    completionTime: null,
    durationMs: null,
    modelUsed: null,
    promptVersion: PROMPT_VERSION,
    summary: 'Queued for sequential execution',
    inputMetadata: {},
    outputFindings: {},
    errorMessage: null,
  };
}

/**
 * Sequential 6-agent pipeline inspired by LangGraph state orchestration:
 * START -> Flight Delay Agent -> Passenger Agent -> Gate Agent -> Baggage Agent -> Crew Agent -> Resolution Agent -> Human Approval Gate -> END
 *
 * Deterministic Python-equivalent TypeScript computes all numbers and constraints first.
 * Gemini synthesizes natural-language analysis and structured JSON recovery recommendations.
 * Never fabricates AI responses when Gemini fails.
 */
export async function startSixAgentWorkflow(
  disruptionId: string,
  triggeredBy: string,
): Promise<AgentWorkflowRun> {
  const db = getDb();
  const disruption = db.disruptions.find((d) => d.id === disruptionId);
  if (!disruption) {
    throw new Error(`Disruption ${disruptionId} not found.`);
  }
  const flight = db.flights.find((f) => f.id === disruption.flightId);
  if (!flight) {
    throw new Error(`Flight ${disruption.flightId} not found.`);
  }
  const airport = db.airports.find((a) => a.id === disruption.airportId);
  if (!airport) {
    throw new Error(`Airport ${disruption.airportId} not found.`);
  }

  const executionId = generateId('EXE');
  const startedAt = new Date().toISOString();

  const sequence: AgentName[] = [
    'FLIGHT_DELAY_AGENT',
    'PASSENGER_AGENT',
    'GATE_AGENT',
    'BAGGAGE_AGENT',
    'CREW_AGENT',
    'RESOLUTION_AGENT',
  ];

  const run: AgentWorkflowRun = {
    executionId,
    disruptionId: disruption.id,
    flightId: flight.id,
    airportId: airport.id,
    airportCode: airport.code,
    status: 'RUNNING',
    startedAt,
    completedAt: null,
    triggeredBy,
    recoveryId: null,
    errorMessage: null,
    dataSources: [
      `Digital Twin Store (${flight.dataSource})`,
      'Deterministic Constraint Engines',
      'Open-Meteo API (when available)',
      `Gemini API (${db.settings.geminiModelPrimary})`,
    ],
    state: {
      flight_analysis: null,
      passenger_analysis: null,
      gate_analysis: null,
      baggage_analysis: null,
      crew_analysis: null,
      resolution_analysis: null,
    },
    logs: sequence.map((name, idx) => createInitialLog(executionId, name, idx + 1)),
  };

  disruption.status = 'ANALYZING';
  db.agentRuns.unshift(run);
  if (db.agentRuns.length > 60) {
    db.agentRuns = db.agentRuns.slice(0, 60);
  }
  saveDb();

  addAuditLog({
    actorId: null,
    actorEmail: triggeredBy,
    actorRole: 'OPERATOR',
    action: 'AGENT_WORKFLOW_STARTED',
    category: 'AGENT',
    resourceType: 'DISRUPTION',
    resourceId: disruption.id,
    details: `Started six-agent pipeline ${executionId} for ${flight.flightNumber} (${airport.code}).`,
    outcome: 'SUCCESS',
  });

  // Execute asynchronously so polling endpoints show real live progression
  void executePipelineSteps(run, disruption).catch((err) => {
    run.status = 'FAILED';
    run.errorMessage = err instanceof Error ? err.message : String(err);
    run.completedAt = new Date().toISOString();
    saveDb();
  });

  return run;
}

async function executePipelineSteps(
  run: AgentWorkflowRun,
  disruption: DisruptionRecord,
): Promise<void> {
  const db = getDb();
  const flight = db.flights.find((f) => f.id === disruption.flightId)!;
  const airport = db.airports.find((a) => a.id === disruption.airportId)!;
  const primaryModel = db.settings.geminiModelPrimary || 'gemini-helium';
  const secondaryModel = db.settings.geminiModelSecondary || 'gemini-3.5-flash-lite';

  const getLog = (name: AgentName) => run.logs.find((l) => l.agentName === name)!;
  const aiErrors: string[] = [];

  // Retrieve live weather context once (never assumes weather caused delay)
  const weather = await getAirportWeather(airport);

  // ---------------- AGENT 1: FLIGHT DELAY AGENT ----------------
  const log1 = getLog('FLIGHT_DELAY_AGENT');
  const t1 = Date.now();
  log1.status = 'RUNNING';
  log1.startTime = new Date().toISOString();
  log1.summary = 'Analyzing schedule deviation and downstream aircraft dependencies';
  saveDb();

  const downstreamFlight = flight.downstreamFlightId
    ? db.flights.find((f) => f.id === flight.downstreamFlightId)
    : undefined;
  const computedSeverity =
    flight.status === 'CANCELLED' || flight.status === 'DIVERTED'
      ? 'CRITICAL'
      : classifyDelaySeverity(flight.delayMinutes, db.settings.delayThresholds) ??
        disruption.severity;

  const flightDeterministic = {
    flightNumber: flight.flightNumber,
    route: `${flight.originCode} → ${flight.destinationCode}`,
    aircraftType: flight.aircraftType,
    aircraftRegistration: flight.aircraftRegistration ?? 'Not recorded',
    status: flight.status,
    delayMinutes: flight.delayMinutes,
    severity: computedSeverity,
    downstreamFlight: downstreamFlight
      ? `${downstreamFlight.flightNumber} (${downstreamFlight.originCode}→${downstreamFlight.destinationCode})`
      : 'None linked',
    weatherContext:
      weather.status === 'AVAILABLE'
        ? `${weather.conditionLabel}, ${weather.temperatureC ?? 'N/A'}°C, wind ${weather.windSpeedKmh ?? 'N/A'} km/h (Risk: ${weather.operationalRisk})`
        : 'Open-Meteo weather unavailable',
    dataSource: flight.dataSource,
  };

  log1.inputMetadata = {
    flightId: flight.id,
    delayMinutes: flight.delayMinutes,
    weatherAvailable: weather.status === 'AVAILABLE',
  };

  const agent1Ai = await generateStructuredJson({
    primaryModel,
    secondaryModel,
    thinkingLevel: 'low',
    systemInstruction:
      'You are the AeroNexus Flight Delay Agent. Analyze only the provided factual flight data. Never fabricate live data or claim weather caused a delay without evidence. Be concise.',
    prompt: `Analyze this flight disruption:\n${JSON.stringify(flightDeterministic, null, 2)}\nDisruption description: ${disruption.description}`,
    jsonSchema: NARRATIVE_JSON_SCHEMA,
    zodSchema: AgentNarrativeOutputZodSchema,
  });

  log1.completionTime = new Date().toISOString();
  log1.durationMs = Date.now() - t1;
  if (agent1Ai.ok) {
    log1.status = 'COMPLETED';
    log1.modelUsed = agent1Ai.modelUsed;
    log1.summary = agent1Ai.data.executive_summary;
    log1.outputFindings = { deterministic: flightDeterministic, ai: agent1Ai.data };
    run.state.flight_analysis = log1.outputFindings;
  } else {
    aiErrors.push(`Flight Delay Agent: ${agent1Ai.error}`);
    log1.status = 'FAILED';
    log1.modelUsed = agent1Ai.modelAttempted;
    log1.errorMessage = agent1Ai.error;
    log1.summary = 'Gemini synthesis failed; deterministic delay calculations preserved.';
    log1.outputFindings = { deterministic: flightDeterministic, ai: null };
    run.state.flight_analysis = log1.outputFindings;
  }
  saveDb();

  // ---------------- AGENT 2: PASSENGER AGENT ----------------
  const log2 = getLog('PASSENGER_AGENT');
  const t2 = Date.now();
  log2.status = 'RUNNING';
  log2.startTime = new Date().toISOString();
  log2.summary = 'Evaluating affected manifest, connection risks, and special assistance';
  saveDb();

  const paxEval = evaluatePassengerImpact(
    flight,
    db.passengers,
    db.settings.connectionRiskThresholdMinutes,
  );
  const paxDeterministic = {
    totalAffected: paxEval.totalAffected,
    connectingCount: paxEval.connectingCount,
    missedConnectionRiskCount: paxEval.missedConnectionRiskCount,
    specialAssistanceCount: paxEval.specialAssistanceCount,
    specialAssistanceTypes: paxEval.specialAssistancePassengers.map((p) => p.specialAssistance),
    rebookingEligibleCount: paxEval.rebookingEligibleCount,
    connectionThresholdMinutes: db.settings.connectionRiskThresholdMinutes,
    note: 'Never invent seat availability or confirmed bookings.',
  };

  log2.inputMetadata = {
    flightId: flight.id,
    manifestCount: paxEval.totalAffected,
    thresholdMinutes: db.settings.connectionRiskThresholdMinutes,
  };

  const agent2Ai = await generateStructuredJson({
    primaryModel,
    secondaryModel,
    thinkingLevel: 'low',
    systemInstruction:
      'You are the AeroNexus Passenger Agent. Prioritize vulnerable passengers and missed-connection risks based strictly on the provided counts. Never invent seat inventory or confirmed rebookings.',
    prompt: `Flight ${flight.flightNumber} (${flight.status}, delay ${flight.delayMinutes}m) passenger impact:\n${JSON.stringify(paxDeterministic, null, 2)}`,
    jsonSchema: NARRATIVE_JSON_SCHEMA,
    zodSchema: AgentNarrativeOutputZodSchema,
  });

  log2.completionTime = new Date().toISOString();
  log2.durationMs = Date.now() - t2;
  if (agent2Ai.ok) {
    log2.status = 'COMPLETED';
    log2.modelUsed = agent2Ai.modelUsed;
    log2.summary = agent2Ai.data.executive_summary;
    log2.outputFindings = { deterministic: paxDeterministic, ai: agent2Ai.data };
    run.state.passenger_analysis = log2.outputFindings;
  } else {
    aiErrors.push(`Passenger Agent: ${agent2Ai.error}`);
    log2.status = 'FAILED';
    log2.modelUsed = agent2Ai.modelAttempted;
    log2.errorMessage = agent2Ai.error;
    log2.summary = 'Gemini synthesis failed; deterministic passenger impact preserved.';
    log2.outputFindings = { deterministic: paxDeterministic, ai: null };
    run.state.passenger_analysis = log2.outputFindings;
  }
  saveDb();

  // ---------------- AGENT 3: GATE AGENT ----------------
  const log3 = getLog('GATE_AGENT');
  const t3 = Date.now();
  log3.status = 'RUNNING';
  log3.startTime = new Date().toISOString();
  log3.summary = 'Checking deterministic gate conflicts and aircraft compatibility';
  saveDb();

  const currentGate = db.gates.find((g) => g.id === flight.gateId);
  const airportGates = db.gates.filter((g) => g.airportId === airport.id);
  const conflicts = detectGateConflicts(db.flights, airportGates).filter((c) =>
    c.conflictingFlightIds.includes(flight.id),
  );
  const alternatives = findAlternativeGates(flight, db.gates, db.flights);

  const gateDeterministic = {
    currentGate: currentGate
      ? `${currentGate.gateNumber} (Terminal ${currentGate.terminal}, ${currentGate.availabilityStatus})`
      : 'Unassigned',
    aircraftType: flight.aircraftType,
    conflictsFound: conflicts.length,
    conflictDetails: conflicts.map((c) => c.reason),
    compatibleAlternativeGates: alternatives.map(
      (g) => `${g.gateNumber} (T${g.terminal.replace(/^T/, '')}, ${g.availabilityStatus})`,
    ),
  };

  log3.inputMetadata = {
    flightId: flight.id,
    airportGatesChecked: airportGates.length,
    conflictsFound: conflicts.length,
  };

  const agent3Ai = await generateStructuredJson({
    primaryModel,
    secondaryModel,
    thinkingLevel: 'low',
    systemInstruction:
      'You are the AeroNexus Gate Agent. Use strictly the deterministic gate conflict results and compatible alternative gate list provided. Never invent non-existent gates.',
    prompt: `Gate evaluation for ${flight.flightNumber} at ${airport.code}:\n${JSON.stringify(gateDeterministic, null, 2)}`,
    jsonSchema: NARRATIVE_JSON_SCHEMA,
    zodSchema: AgentNarrativeOutputZodSchema,
  });

  log3.completionTime = new Date().toISOString();
  log3.durationMs = Date.now() - t3;
  if (agent3Ai.ok) {
    log3.status = 'COMPLETED';
    log3.modelUsed = agent3Ai.modelUsed;
    log3.summary = agent3Ai.data.executive_summary;
    log3.outputFindings = { deterministic: gateDeterministic, ai: agent3Ai.data };
    run.state.gate_analysis = log3.outputFindings;
  } else {
    aiErrors.push(`Gate Agent: ${agent3Ai.error}`);
    log3.status = 'FAILED';
    log3.modelUsed = agent3Ai.modelAttempted;
    log3.errorMessage = agent3Ai.error;
    log3.summary = 'Gemini synthesis failed; deterministic gate compatibility preserved.';
    log3.outputFindings = { deterministic: gateDeterministic, ai: null };
    run.state.gate_analysis = log3.outputFindings;
  }
  saveDb();

  // ---------------- AGENT 4: BAGGAGE AGENT ----------------
  const log4 = getLog('BAGGAGE_AGENT');
  const t4 = Date.now();
  log4.status = 'RUNNING';
  log4.startTime = new Date().toISOString();
  log4.summary = 'Assessing baggage tags, transfer risks, and exception queues';
  saveDb();

  const bagEval = evaluateBaggageImpact(flight, db.baggage);
  const bagDeterministic = {
    totalAffectedBags: bagEval.totalAffected,
    transferBags: bagEval.transferCount,
    delayedOrExceptionBags: bagEval.delayedOrExceptionCount,
    atRiskCount: bagEval.atRiskCount,
    flaggedTags: bagEval.bags
      .filter((b) => b.atRisk || b.currentStatus === 'Exception' || b.currentStatus === 'Delayed')
      .map((b) => `${b.baggageTag} (${b.currentStatus} at ${b.handlingLocation})`),
  };

  log4.inputMetadata = { flightId: flight.id, baggageCount: bagEval.totalAffected };

  const agent4Ai = await generateStructuredJson({
    primaryModel,
    secondaryModel,
    thinkingLevel: 'low',
    systemInstruction:
      'You are the AeroNexus Baggage Agent. Never invent baggage scan events or claim baggage was already transferred without evidence. Recommend clear ramp/BHS coordination.',
    prompt: `Baggage analysis for ${flight.flightNumber}:\n${JSON.stringify(bagDeterministic, null, 2)}`,
    jsonSchema: NARRATIVE_JSON_SCHEMA,
    zodSchema: AgentNarrativeOutputZodSchema,
  });

  log4.completionTime = new Date().toISOString();
  log4.durationMs = Date.now() - t4;
  if (agent4Ai.ok) {
    log4.status = 'COMPLETED';
    log4.modelUsed = agent4Ai.modelUsed;
    log4.summary = agent4Ai.data.executive_summary;
    log4.outputFindings = { deterministic: bagDeterministic, ai: agent4Ai.data };
    run.state.baggage_analysis = log4.outputFindings;
  } else {
    aiErrors.push(`Baggage Agent: ${agent4Ai.error}`);
    log4.status = 'FAILED';
    log4.modelUsed = agent4Ai.modelAttempted;
    log4.errorMessage = agent4Ai.error;
    log4.summary = 'Gemini synthesis failed; deterministic baggage risk findings preserved.';
    log4.outputFindings = { deterministic: bagDeterministic, ai: null };
    run.state.baggage_analysis = log4.outputFindings;
  }
  saveDb();

  // ---------------- AGENT 5: CREW AGENT ----------------
  const log5 = getLog('CREW_AGENT');
  const t5 = Date.now();
  log5.status = 'RUNNING';
  log5.startTime = new Date().toISOString();
  log5.summary = 'Validating simulated duty limits, rest periods, and qualifications';
  saveDb();

  const assignedCrew = db.crew.filter((c) => c.assignedFlightId === flight.id);
  const crewWarnings = evaluateCrewConstraints(
    assignedCrew,
    db.flights,
    db.settings.crewSimulationLimits,
  );
  const qualifiedStandby = db.crew.filter(
    (c) =>
      c.baseAirportId === airport.id &&
      c.availability === 'AVAILABLE' &&
      c.qualifications.includes(flight.aircraftType),
  );

  const crewDeterministic = {
    assignedCrewCount: assignedCrew.length,
    assignedCrew: assignedCrew.map(
      (c) => `${c.name} (${c.role}, ${c.availability}, duty ${c.dutyHoursElapsed}h/${c.maxDutyHoursLimit}h)`,
    ),
    dutyWarnings: crewWarnings.map((w) => `[${w.severity}] ${w.name}: ${w.reason}`),
    qualifiedStandbyCount: qualifiedStandby.length,
    qualifiedStandby: qualifiedStandby.map((c) => `${c.name} (${c.role})`),
    simulationAssumptionNote: `Max duty ${db.settings.crewSimulationLimits.maxDutyHours}h / min rest ${db.settings.crewSimulationLimits.minRestHours}h are configurable simulation assumptions, not statutory determinations.`,
  };

  log5.inputMetadata = {
    flightId: flight.id,
    assignedCrewCount: assignedCrew.length,
    standbyAvailable: qualifiedStandby.length,
  };

  const agent5Ai = await generateStructuredJson({
    primaryModel,
    secondaryModel,
    thinkingLevel: 'low',
    systemInstruction:
      'You are the AeroNexus Crew Agent. Use the deterministic duty-time checks provided. Explicitly note that duty limits are simulation assumptions rather than regulatory compliance claims.',
    prompt: `Crew analysis for ${flight.flightNumber}:\n${JSON.stringify(crewDeterministic, null, 2)}`,
    jsonSchema: NARRATIVE_JSON_SCHEMA,
    zodSchema: AgentNarrativeOutputZodSchema,
  });

  log5.completionTime = new Date().toISOString();
  log5.durationMs = Date.now() - t5;
  if (agent5Ai.ok) {
    log5.status = 'COMPLETED';
    log5.modelUsed = agent5Ai.modelUsed;
    log5.summary = agent5Ai.data.executive_summary;
    log5.outputFindings = { deterministic: crewDeterministic, ai: agent5Ai.data };
    run.state.crew_analysis = log5.outputFindings;
  } else {
    aiErrors.push(`Crew Agent: ${agent5Ai.error}`);
    log5.status = 'FAILED';
    log5.modelUsed = agent5Ai.modelAttempted;
    log5.errorMessage = agent5Ai.error;
    log5.summary = 'Gemini synthesis failed; deterministic crew checks preserved.';
    log5.outputFindings = { deterministic: crewDeterministic, ai: null };
    run.state.crew_analysis = log5.outputFindings;
  }
  saveDb();

  // ---------------- AGENT 6: RESOLUTION AGENT ----------------
  const log6 = getLog('RESOLUTION_AGENT');
  const t6 = Date.now();
  log6.status = 'RUNNING';
  log6.startTime = new Date().toISOString();
  log6.summary = 'Synthesizing coordinated recovery plan and validating constraints';
  saveDb();

  const consolidatedContext = {
    flight: flightDeterministic,
    passengers: paxDeterministic,
    gates: gateDeterministic,
    baggage: bagDeterministic,
    crew: crewDeterministic,
    disruption: {
      id: disruption.id,
      type: disruption.disruptionType,
      severity: computedSeverity,
      description: disruption.description,
      isSimulated: disruption.isSimulated,
    },
  };

  const resolutionAi = await generateStructuredJson({
    primaryModel,
    secondaryModel,
    thinkingLevel: 'medium',
    systemInstruction:
      'You are the AeroNexus Resolution Agent (Agent 6). Combine findings from Agents 1–5 into a strictly valid JSON recovery plan requiring human approval. Never invent seat availability, gate numbers, or crew names not present in the context. Mark every operational action status as PENDING_APPROVAL and requires_human_approval as true.',
    prompt: `Produce a coordinated recovery plan for:\n${JSON.stringify(consolidatedContext, null, 2)}`,
    jsonSchema: RECOVERY_JSON_SCHEMA,
    zodSchema: RecoveryPlanOutputZodSchema,
  });

  const recoveryId = generateId('REC');
  const now = new Date().toISOString();

  log6.completionTime = now;
  log6.durationMs = Date.now() - t6;

  let recoveryPlan: RecoveryPlanRecord;

  if (resolutionAi.ok) {
    log6.status = 'COMPLETED';
    log6.modelUsed = resolutionAi.modelUsed;
    log6.summary = resolutionAi.data.summary;
    log6.outputFindings = resolutionAi.data;
    run.state.resolution_analysis = resolutionAi.data;

    recoveryPlan = {
      recovery_id: recoveryId,
      execution_id: run.executionId,
      disruption_id: disruption.id,
      flight_id: flight.id,
      flight_number: flight.flightNumber,
      airport_id: airport.id,
      airport_code: airport.code,
      disruption_type: disruption.disruptionType,
      severity: computedSeverity,
      ...resolutionAi.data,
      human_approval_required: true, // Always enforce human approval
      ai_synthesis_status: 'COMPLETED',
      ai_error: null,
      model_used: resolutionAi.modelUsed,
      approval_status: 'PENDING_APPROVAL',
      approved_by: null,
      approved_at: null,
      approval_notes: null,
      is_simulated: disruption.isSimulated,
      created_at: now,
      updated_at: now,
    };
  } else {
    aiErrors.push(`Resolution Agent: ${resolutionAi.error}`);
    log6.status = 'FAILED';
    log6.modelUsed = resolutionAi.modelAttempted;
    log6.errorMessage = resolutionAi.error;
    log6.summary =
      'AI recovery synthesis failed; deterministic impact summary recorded as incomplete.';
    log6.outputFindings = { ai_error: resolutionAi.error, deterministic_snapshot: consolidatedContext };
    run.state.resolution_analysis = log6.outputFindings;

    // Never fabricate a fake "AI succeeded" recovery plan
    recoveryPlan = {
      recovery_id: recoveryId,
      execution_id: run.executionId,
      disruption_id: disruption.id,
      flight_id: flight.id,
      flight_number: flight.flightNumber,
      airport_id: airport.id,
      airport_code: airport.code,
      disruption_type: disruption.disruptionType,
      severity: computedSeverity,
      summary: `AI synthesis unavailable (${resolutionAi.error}). Deterministic operational findings preserved for manual operator review.`,
      impact_analysis: {
        flight_impact: [
          `${flight.flightNumber} (${flight.originCode} → ${flight.destinationCode}) status ${flight.status}, delay ${flight.delayMinutes} min.`,
        ],
        passenger_impact: [
          `${paxEval.totalAffected} passenger(s) on manifest; ${paxEval.missedConnectionRiskCount} flagged for connection risk; ${paxEval.specialAssistanceCount} special assistance.`,
        ],
        gate_impact: [
          conflicts.length > 0
            ? `${conflicts.length} deterministic gate conflict(s) detected.`
            : `No gate conflict detected at ${gateDeterministic.currentGate}.`,
        ],
        baggage_impact: [
          `${bagEval.atRiskCount} of ${bagEval.totalAffected} baggage record(s) flagged at risk.`,
        ],
        crew_impact: [
          crewWarnings.length > 0
            ? `${crewWarnings.length} simulated duty/availability warning(s) flagged.`
            : `No simulated crew duty warnings flagged.`,
        ],
      },
      recommended_actions: [
        {
          action_id: 'ACT-DET-001',
          priority: computedSeverity,
          department: 'FLIGHT_OPS',
          action: 'Perform manual recovery review using deterministic agent metrics above.',
          reason: 'Gemini AI synthesis failed during this run; automated plan generation was halted honestly.',
          requires_human_approval: true,
          status: 'PENDING_APPROVAL',
        },
      ],
      operational_risks: aiErrors,
      assumptions: [
        'Deterministic calculations executed without AI narrative fabrication.',
        'Crew duty limits represent configurable simulation assumptions.',
      ],
      missing_information: [
        'Gemini AI synthesis output could not be completed during this execution.',
      ],
      human_approval_required: true,
      ai_synthesis_status: 'FAILED_FALLBACK_DETERMINISTIC',
      ai_error: resolutionAi.error,
      model_used: resolutionAi.modelAttempted,
      approval_status: 'INCOMPLETE',
      approved_by: null,
      approved_at: null,
      approval_notes: null,
      is_simulated: disruption.isSimulated,
      created_at: now,
      updated_at: now,
    };
  }

  db.recoveryPlans.unshift(recoveryPlan);
  if (db.recoveryPlans.length > 60) {
    db.recoveryPlans = db.recoveryPlans.slice(0, 60);
  }

  run.recoveryId = recoveryId;
  run.completedAt = now;
  const anyFailure = run.logs.some((l) => l.status === 'FAILED');
  run.status = anyFailure ? 'FAILED' : 'COMPLETED';
  run.errorMessage = aiErrors.length > 0 ? aiErrors.join(' | ') : null;
  disruption.status = anyFailure ? 'ACTIVE' : 'RECOVERY_PENDING';
  disruption.updatedAt = now;
  saveDb();

  addAuditLog({
    actorId: null,
    actorEmail: run.triggeredBy,
    actorRole: 'SYSTEM',
    action: anyFailure ? 'AGENT_WORKFLOW_INCOMPLETE' : 'AGENT_WORKFLOW_COMPLETED',
    category: 'AGENT',
    resourceType: 'RECOVERY_PLAN',
    resourceId: recoveryId,
    details: anyFailure
      ? `Workflow ${run.executionId} finished with errors: ${run.errorMessage}`
      : `Workflow ${run.executionId} completed all 6 agents and generated recovery plan ${recoveryId}.`,
    outcome: anyFailure ? 'WARNING' : 'SUCCESS',
  });
}
