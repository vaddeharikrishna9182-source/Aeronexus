import React, { useEffect, useState } from 'react';
import { apiRequest, formatTimeShort } from '../api.ts';
import type { GateItem } from '../types.ts';
import { StatusText } from '../components/StatusText.tsx';

export const GatesPage: React.FC<{ selectedAirportId: string; refreshTick: number }> = ({
  selectedAirportId,
  refreshTick,
}) => {
  const [gates, setGates] = useState<GateItem[]>([]);
  const [conflicts, setConflicts] = useState<Array<{ gateNumber: string; reason: string }>>([]);

  useEffect(() => {
    apiRequest<{ gates: GateItem[]; conflicts: Array<{ gateNumber: string; reason: string }> }>(
      `/api/gates?airportId=${encodeURIComponent(selectedAirportId)}`,
    )
      .then((res) => {
        setGates(res.gates);
        setConflicts(res.conflicts);
      })
      .catch(() => {});
  }, [selectedAirportId, refreshTick]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-[#F8FAFC]">Gate management</h2>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Deterministic stand allocation, compatibility checks, and conflict detection
        </p>
      </div>

      {conflicts.length > 0 && (
        <div className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/35 p-4 text-xs text-[#FCA5A5] space-y-1">
          <div className="font-semibold text-[#EF4444]">
            {conflicts.length} active gate conflict{conflicts.length > 1 ? 's' : ''} detected
          </div>
          {conflicts.map((c, idx) => (
            <div key={idx}>{c.reason}</div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {gates.map((g) => (
          <div
            key={g.id}
            className={`rounded-xl bg-[#151F30] border p-4 ${
              g.hasConflict ? 'border-[#EF4444]' : 'border-slate-800/80'
            }`}
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="font-mono text-lg font-semibold text-[#F8FAFC]">
                  {g.gateNumber}
                </div>
                <div className="text-xs text-[#64748B]">
                  {g.airportCode} · Terminal {g.terminal}
                </div>
              </div>
              <StatusText status={g.hasConflict ? 'CRITICAL' : g.availabilityStatus} label={g.hasConflict ? 'Conflict' : undefined} className="text-xs" />
            </div>
            <div className="mt-3 pt-3 border-t border-slate-800/70 text-xs space-y-1 text-[#94A3B8]">
              <div className="flex justify-between">
                <span>Assigned</span>
                <span className="font-mono text-[#F8FAFC]">{g.currentFlightNumber ?? 'Free'}</span>
              </div>
              <div className="flex justify-between">
                <span>Release est.</span>
                <span className="font-mono tabular-nums text-[#CBD5E1]">{formatTimeShort(g.estimatedReleaseTime)}</span>
              </div>
              <div className="text-[11px] text-[#64748B] truncate pt-1">
                Compat: {g.aircraftCompatibility.join(', ')}
              </div>
            </div>
            {g.conflictReason && (
              <p className="mt-2 text-[11px] text-[#FCA5A5]">{g.conflictReason}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
