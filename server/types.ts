export type UserRole = 'ADMIN' | 'OPERATOR' | 'VIEWER';

export type DataSourceType = 'REAL' | 'SIMULATED';

export type FlightStatus =
  | 'SCHEDULED'
  | 'BOARDING'
  | 'DEPARTED'
  | 'IN_FLIGHT'
  | 'LANDED'
  | 'DELAYED'
  | 'CANCELLED'
  | 'DIVERTED';

export type DisruptionSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type DisruptionType =
  | 'FLIGHT_DELAY'
  | 'FLIGHT_CANCELLATION'
  | 'FLIGHT_DIVERSION'
  | 'WEATHER_RISK'
  | 'GATE_CONFLICT'
  | 'PASSENGER_CONNECTION_RISK'
  | 'BAGGAGE_TRANSFER_RISK'
  | 'CREW_UNAVAILABILITY';

export type BaggageStatus =
  | 'Checked In'
  | 'Screened'
  | 'Loaded'
  | 'In Transit'
  | 'Unloaded'
  | 'Transferred'
  | 'Delayed'
  | 'Exception';

export type AgentName =
  | 'FLIGHT_DELAY_AGENT'
  | 'PASSENGER_AGENT'
  | 'GATE_AGENT'
  | 'BAGGAGE_AGENT'
  | 'CREW_AGENT'
  | 'RESOLUTION_AGENT';

export type ExecutionStatus =
  | 'PENDING'
  | 'RUNNING'
  | 'COMPLETED'
  | 'FAILED'
  | 'SKIPPED';

export type ApprovalStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'INCOMPLETE';

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AirportRecord {
  id: string;
  code: string; // HYD, BOM, VTZ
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
  dataSource: DataSourceType;
  createdAt: string;
  updatedAt: string;
}

export interface GateRecord {
  id: string;
  airportId: string;
  gateNumber: string;
  terminal: string;
  aircraftCompatibility: string[]; // e.g. ['A320', 'A321', 'B737', 'B787']
  availabilityStatus: 'AVAILABLE' | 'OCCUPIED' | 'MAINTENANCE' | 'UNAVAILABLE';
  currentFlightId: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  estimatedReleaseTime: string | null;
  hasConflict: boolean;
  conflictReason: string | null;
  isSimulated: boolean;
  dataSource: DataSourceType;
  createdAt: string;
  updatedAt: string;
}

export interface FlightRecord {
  id: string;
  flightNumber: string;
  airline: string;
  aircraftType: string;
  aircraftRegistration: string | null;
  airportId: string; // Hub airport context (HYD / BOM / VTZ)
  direction: 'DEPARTURE' | 'ARRIVAL';
  originCode: string;
  destinationCode: string;
  scheduledDeparture: string;
  estimatedDeparture: string;
  actualDeparture: string | null;
  scheduledArrival: string;
  estimatedArrival: string;
  actualArrival: string | null;
  status: FlightStatus;
  delayMinutes: number;
  gateId: string | null;
  gateNumber: string | null;
  terminal: string | null;
  downstreamFlightId: string | null;
  isSimulated: boolean;
  dataSource: DataSourceType;
  lastUpdated: string;
  createdAt: string;
  updatedAt: string;
}

export interface PassengerRecord {
  id: string;
  bookingReference: string;
  flightId: string;
  name: string;
  seatNumber: string;
  contactPhone: string;
  contactEmail: string;
  boardingStatus: 'BOOKED' | 'CHECKED_IN' | 'BOARDED' | 'MISSED' | 'REBOOKED' | 'CANCELLED';
  connectionFlightId: string | null;
  connectionFlightNumber: string | null;
  connectionTimeMinutes: number | null;
  specialAssistance: string | null;
  rebookingEligible: boolean;
  checkedInAt: string | null;
  checkInToken: string | null;
  isSimulated: boolean;
  dataSource: DataSourceType;
  createdAt: string;
  updatedAt: string;
}

export interface BaggageHistoryEvent {
  status: BaggageStatus;
  location: string;
  timestamp: string;
  note: string;
}

export interface BaggageRecord {
  id: string;
  baggageTag: string;
  passengerId: string;
  bookingReference: string;
  flightId: string;
  currentStatus: BaggageStatus;
  handlingLocation: string;
  connectionFlightId: string | null;
  transferRequired: boolean;
  atRisk: boolean;
  riskReason: string | null;
  weightKg: number;
  history: BaggageHistoryEvent[];
  isSimulated: boolean;
  dataSource: DataSourceType;
  createdAt: string;
  updatedAt: string;
}

export interface CrewRecord {
  id: string;
  identifier: string;
  name: string;
  role: 'CAPTAIN' | 'FIRST_OFFICER' | 'PURSER' | 'CABIN_CREW';
  baseAirportId: string;
  assignedFlightId: string | null;
  availability: 'AVAILABLE' | 'ASSIGNED' | 'REST' | 'UNAVAILABLE';
  dutyStartTime: string | null;
  dutyEndTime: string | null;
  dutyHoursElapsed: number;
  maxDutyHoursLimit: number; // Simulation assumption
  restPeriodHours: number;
  minRestHoursRequired: number; // Simulation assumption
  qualifications: string[]; // e.g. ['A320', 'B737']
  hasDutyWarning: boolean;
  warningReason: string | null;
  isSimulated: boolean;
  dataSource: DataSourceType;
  createdAt: string;
  updatedAt: string;
}

export interface DisruptionRecord {
  id: string;
  flightId: string;
  flightNumber: string;
  airportId: string;
  airportCode: string;
  disruptionType: DisruptionType;
  severity: DisruptionSeverity;
  description: string;
  detectionTimestamp: string;
  evidenceSource: string;
  status: 'ACTIVE' | 'ANALYZING' | 'RECOVERY_PENDING' | 'RESOLVED' | 'RESET';
  operationalImpact: string;
  isSimulated: boolean;
  simulationScenario: string | null;
  dataSource: DataSourceType;
  createdAt: string;
  updatedAt: string;
}

export interface AgentExecutionLog {
  id: string;
  executionId: string;
  agentName: AgentName;
  sequenceOrder: number;
  status: ExecutionStatus;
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

export interface RecommendedAction {
  action_id: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  department: 'FLIGHT_OPS' | 'PASSENGER' | 'GATE' | 'BAGGAGE' | 'CREW' | 'SECURITY';
  action: string;
  reason: string;
  requires_human_approval: boolean;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
}

export interface RecoveryPlanRecord {
  recovery_id: string;
  execution_id: string;
  disruption_id: string;
  flight_id: string;
  flight_number: string;
  airport_id: string;
  airport_code: string;
  disruption_type: string;
  severity: DisruptionSeverity;
  summary: string;
  impact_analysis: {
    flight_impact: string[];
    passenger_impact: string[];
    gate_impact: string[];
    baggage_impact: string[];
    crew_impact: string[];
  };
  recommended_actions: RecommendedAction[];
  operational_risks: string[];
  assumptions: string[];
  missing_information: string[];
  human_approval_required: boolean;
  ai_synthesis_status: 'COMPLETED' | 'FAILED_FALLBACK_DETERMINISTIC';
  ai_error: string | null;
  model_used: string | null;
  approval_status: ApprovalStatus;
  approved_by: string | null;
  approved_at: string | null;
  approval_notes: string | null;
  is_simulated: boolean;
  created_at: string;
  updated_at: string;
}

export interface AgentWorkflowRun {
  executionId: string;
  disruptionId: string;
  flightId: string;
  airportId: string;
  airportCode: string;
  status: ExecutionStatus;
  startedAt: string;
  completedAt: string | null;
  triggeredBy: string;
  recoveryId: string | null;
  errorMessage: string | null;
  dataSources: string[];
  state: {
    flight_analysis: Record<string, unknown> | null;
    passenger_analysis: Record<string, unknown> | null;
    gate_analysis: Record<string, unknown> | null;
    baggage_analysis: Record<string, unknown> | null;
    crew_analysis: Record<string, unknown> | null;
    resolution_analysis: Record<string, unknown> | null;
  };
  logs: AgentExecutionLog[];
}

export interface NotificationRecord {
  id: string;
  passengerId: string | null;
  bookingReference: string | null;
  flightId: string | null;
  flightNumber: string | null;
  recipientMasked: string;
  channel: 'WHATSAPP' | 'SMS' | 'EMAIL';
  templateName: string;
  messageBody: string;
  checkInUrl: string | null;
  provider: 'TWILIO_WHATSAPP' | 'INTERNAL_LOG';
  deliveryStatus: 'PENDING_PROVIDER' | 'NOT_CONFIGURED' | 'SENT' | 'DELIVERED' | 'FAILED';
  providerMessageSid: string | null;
  providerNote: string;
  createdAt: string;
  createdBy: string;
}

export interface AuditLogRecord {
  id: string;
  timestamp: string;
  actorId: string | null;
  actorEmail: string;
  actorRole: UserRole | 'SYSTEM';
  action: string;
  category:
    | 'AUTH'
    | 'DISRUPTION'
    | 'SIMULATION'
    | 'AGENT'
    | 'RECOVERY'
    | 'NOTIFICATION'
    | 'DATA_SYNC'
    | 'SETTINGS'
    | 'CHECKIN'
    | 'ERROR';
  resourceType: string;
  resourceId: string | null;
  details: string;
  outcome: 'SUCCESS' | 'FAILURE' | 'WARNING';
}

export interface SystemSettings {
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

export interface WeatherData {
  airportId: string;
  airportCode: string;
  status: 'AVAILABLE' | 'UNAVAILABLE';
  source: 'Open-Meteo API';
  fetchedAt: string;
  isStale: boolean;
  temperatureC: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg: number | null;
  precipitationMm: number | null;
  visibilityMeters: number | null;
  weatherCode: number | null;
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

export interface TelemetryAircraft {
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
}

export interface TelemetryData {
  airportId: string;
  airportCode: string;
  status: 'AVAILABLE' | 'EMPTY_AIRSPACE' | 'UNAVAILABLE';
  source: 'OpenSky Network API';
  fetchedAt: string;
  lastSuccessfulSync: string | null;
  isStale: boolean;
  aircraftCount: number;
  aircraft: TelemetryAircraft[];
  boundingBox: { lamin: number; lomin: number; lamax: number; lomax: number };
  notice: string;
  errorMessage: string | null;
}

export interface DatabaseSchema {
  users: UserRecord[];
  airports: AirportRecord[];
  gates: GateRecord[];
  flights: FlightRecord[];
  passengers: PassengerRecord[];
  baggage: BaggageRecord[];
  crew: CrewRecord[];
  disruptions: DisruptionRecord[];
  agentRuns: AgentWorkflowRun[];
  recoveryPlans: RecoveryPlanRecord[];
  notifications: NotificationRecord[];
  auditLogs: AuditLogRecord[];
  settings: SystemSettings;
  baselineSnapshot: {
    flights: FlightRecord[];
    gates: GateRecord[];
    crew: CrewRecord[];
    passengers: PassengerRecord[];
    baggage: BaggageRecord[];
    disruptions: DisruptionRecord[];
  } | null;
}
