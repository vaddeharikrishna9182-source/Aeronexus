import { z } from 'zod';

export const LoginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(6).max(200),
});

export const RegisterSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(200),
});

export const AdminBootstrapSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(200),
});

export const CreateUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(200),
  role: z.enum(['ADMIN', 'OPERATOR', 'VIEWER']),
});

export const CreateAirportSchema = z.object({
  code: z.string().trim().toUpperCase().min(3).max(4),
  icao: z.string().trim().toUpperCase().min(4).max(4),
  name: z.string().trim().min(3).max(160),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  country: z.string().trim().min(2).max(80).default('India'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  elevationFt: z.number().min(-200).max(18000).default(100),
  timezone: z.string().trim().min(3).max(60).default('Asia/Kolkata'),
  terminals: z.array(z.string().trim().min(1).max(20)).min(1),
  runwayCount: z.number().int().min(1).max(8).default(2),
});

export const SimulateDisruptionSchema = z.object({
  flightId: z.string().trim().min(1).max(80),
  scenario: z.enum([
    'DELAY_30',
    'DELAY_60',
    'DELAY_90',
    'CANCELLATION',
    'DIVERSION',
    'SEVERE_WEATHER',
    'GATE_UNAVAILABLE',
    'CREW_UNAVAILABLE',
  ]),
  notes: z.string().trim().max(400).optional(),
});

export const RecoveryDecisionSchema = z.object({
  notes: z.string().trim().max(500).optional(),
});

export const NotificationSendSchema = z.object({
  passengerId: z.string().trim().optional(),
  flightId: z.string().trim().optional(),
  templateName: z.enum([
    'FLIGHT_DELAY_ALERT',
    'FLIGHT_CANCELLATION_ALERT',
    'GATE_CHANGE_ALERT',
    'REBOOKING_ADVISORY',
    'CHECKIN_LINK',
  ]),
  messageBody: z.string().trim().min(5).max(1000),
  includeCheckInLink: z.boolean().optional(),
});

export const UpdateSettingsSchema = z.object({
  delayThresholds: z
    .object({
      lowMin: z.number().int().min(5).max(60),
      mediumMin: z.number().int().min(15).max(120),
      highMin: z.number().int().min(30).max(240),
      criticalMin: z.number().int().min(60).max(480),
    })
    .optional(),
  crewSimulationLimits: z
    .object({
      maxDutyHours: z.number().min(4).max(20),
      minRestHours: z.number().min(4).max(24),
    })
    .optional(),
  connectionRiskThresholdMinutes: z.number().int().min(15).max(180).optional(),
  autoRefreshSeconds: z.number().int().min(15).max(300).optional(),
  geminiModelPrimary: z.string().trim().min(3).max(80).optional(),
  geminiModelSecondary: z.string().trim().min(3).max(80).optional(),
});

export const RecommendedActionZodSchema = z.object({
  action_id: z.string().min(1),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  department: z.enum(['FLIGHT_OPS', 'PASSENGER', 'GATE', 'BAGGAGE', 'CREW', 'SECURITY']),
  action: z.string().min(3),
  reason: z.string().min(3),
  requires_human_approval: z.boolean(),
  status: z.enum(['PENDING_APPROVAL', 'APPROVED', 'REJECTED']).default('PENDING_APPROVAL'),
});

export const RecoveryPlanOutputZodSchema = z.object({
  summary: z.string().min(5),
  impact_analysis: z.object({
    flight_impact: z.array(z.string()),
    passenger_impact: z.array(z.string()),
    gate_impact: z.array(z.string()),
    baggage_impact: z.array(z.string()),
    crew_impact: z.array(z.string()),
  }),
  recommended_actions: z.array(RecommendedActionZodSchema).min(1),
  operational_risks: z.array(z.string()),
  assumptions: z.array(z.string()),
  missing_information: z.array(z.string()),
  human_approval_required: z.boolean(),
});

export const AgentNarrativeOutputZodSchema = z.object({
  executive_summary: z.string().min(5),
  key_findings: z.array(z.string()).min(1),
  recommendations: z.array(z.string()).min(1),
  risk_notes: z.array(z.string()),
});
