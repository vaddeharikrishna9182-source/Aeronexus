import React from 'react';

const STATUS_COLOR_MAP: Record<string, string> = {
  // Positive / Active
  OPERATIONAL: 'text-[#22C55E]',
  AVAILABLE: 'text-[#22C55E]',
  ON_TIME: 'text-[#22C55E]',
  LANDED: 'text-[#22C55E]',
  BOARDED: 'text-[#22C55E]',
  COMPLETED: 'text-[#22C55E]',
  APPROVED: 'text-[#22C55E]',
  RESOLVED: 'text-[#22C55E]',
  SUCCESS: 'text-[#22C55E]',
  LOW: 'text-[#22C55E]',
  DELIVERED: 'text-[#22C55E]',
  SENT: 'text-[#06B6D4]',
  LOADED: 'text-[#22C55E]',
  TRANSFERRED: 'text-[#22C55E]',

  // Active in-progress / Cyan
  IN_FLIGHT: 'text-[#06B6D4]',
  BOARDING: 'text-[#06B6D4]',
  RUNNING: 'text-[#06B6D4]',
  ANALYZING: 'text-[#06B6D4]',
  IN_TRANSIT: 'text-[#06B6D4]',
  'In Transit': 'text-[#06B6D4]',
  CHECKED_IN: 'text-[#06B6D4]',
  'Checked In': 'text-[#06B6D4]',
  Screened: 'text-[#38BDF8]',
  ASSIGNED: 'text-[#94A3B8]',
  OCCUPIED: 'text-[#94A3B8]',
  SCHEDULED: 'text-[#CBD5E1]',
  BOOKED: 'text-[#CBD5E1]',
  PENDING: 'text-[#94A3B8]',
  PENDING_APPROVAL: 'text-[#F59E0B]',
  RECOVERY_PENDING: 'text-[#F59E0B]',
  SKIPPED: 'text-[#64748B]',

  // Warning / Medium
  DELAYED: 'text-[#F59E0B]',
  Delayed: 'text-[#F59E0B]',
  MEDIUM: 'text-[#F59E0B]',
  MODERATE: 'text-[#F59E0B]',
  WARNING: 'text-[#F59E0B]',
  CONSTRAINED: 'text-[#F59E0B]',
  MAINTENANCE: 'text-[#F59E0B]',
  REST: 'text-[#F59E0B]',
  NOT_CONFIGURED: 'text-[#F59E0B]',
  INCOMPLETE: 'text-[#F59E0B]',
  WEATHER_WATCH: 'text-[#F59E0B]',

  // Critical / High / Failure
  CRITICAL: 'text-[#EF4444]',
  HIGH: 'text-[#EF4444]',
  CANCELLED: 'text-[#EF4444]',
  DIVERTED: 'text-[#EF4444]',
  FAILED: 'text-[#EF4444]',
  FAILURE: 'text-[#EF4444]',
  REJECTED: 'text-[#EF4444]',
  UNAVAILABLE: 'text-[#EF4444]',
  Exception: 'text-[#EF4444]',
  ACTIVE: 'text-[#EF4444]',
  MISSED: 'text-[#EF4444]',
};

export function formatStatusLabel(status: string): string {
  return status
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Unboxed semantic status label adhering to strict zero-pill typography discipline.
 * Uses color + explicit human-readable text for accessibility.
 */
export const StatusText: React.FC<{
  status: string;
  label?: string;
  className?: string;
}> = ({ status, label, className = '' }) => {
  const color = STATUS_COLOR_MAP[status] || STATUS_COLOR_MAP[status.toUpperCase()] || 'text-[#94A3B8]';
  return (
    <span className={`font-medium whitespace-nowrap ${color} ${className}`}>
      {label ?? formatStatusLabel(status)}
    </span>
  );
};
