import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api.ts';
import type { CrewItem } from '../types.ts';
import { StatusText } from '../components/StatusText.tsx';

export const CrewPage: React.FC<{ selectedAirportId: string; refreshTick: number }> = ({
  selectedAirportId,
  refreshTick,
}) => {
  const [crew, setCrew] = useState<CrewItem[]>([]);
  const [assumptions, setAssumptions] = useState<{ maxDutyHours: number; minRestHours: number } | null>(null);

  useEffect(() => {
    apiRequest<{
      crew: CrewItem[];
      simulationAssumptions: { maxDutyHours: number; minRestHours: number };
    }>(`/api/crew?airportId=${encodeURIComponent(selectedAirportId)}`)
      .then((res) => {
        setCrew(res.crew);
        setAssumptions(res.simulationAssumptions);
      })
      .catch(() => {});
  }, [selectedAirportId, refreshTick]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-semibold text-[#F8FAFC]">Crew management</h2>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Deterministic duty-time and qualification checks
          {assumptions
            ? ` · Simulation assumptions: max ${assumptions.maxDutyHours}h duty / min ${assumptions.minRestHours}h rest (not regulatory determinations)`
            : ''}
        </p>
      </div>

      <div className="rounded-xl bg-[#151F30] border border-slate-800/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#101827]/80 text-[#94A3B8] border-b border-slate-800/80">
              <tr>
                <th className="py-3 px-4 font-medium">ID</th>
                <th className="py-3 px-4 font-medium">Crew member</th>
                <th className="py-3 px-4 font-medium">Role</th>
                <th className="py-3 px-4 font-medium">Base</th>
                <th className="py-3 px-4 font-medium">Assigned flight</th>
                <th className="py-3 px-4 font-medium">Duty / Limit</th>
                <th className="py-3 px-4 font-medium">Rest</th>
                <th className="py-3 px-4 font-medium">Qualifications</th>
                <th className="py-3 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {crew.map((c) => (
                <tr key={c.id} className="hover:bg-[#1E2B42]/40 transition-colors">
                  <td className="py-3 px-4 font-mono text-[#94A3B8]">{c.identifier}</td>
                  <td className="py-3 px-4 font-medium text-[#F8FAFC] whitespace-nowrap">{c.name}</td>
                  <td className="py-3 px-4 text-[#CBD5E1]">{c.role.replace(/_/g, ' ')}</td>
                  <td className="py-3 px-4 font-mono text-[#CBD5E1]">{c.baseAirportCode}</td>
                  <td className="py-3 px-4 font-mono text-[#CBD5E1]">{c.assignedFlightNumber ?? 'Standby'}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#F8FAFC]">
                    {c.dutyHoursElapsed.toFixed(1)}h / {c.maxDutyHoursLimit}h
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#94A3B8]">
                    {c.restPeriodHours.toFixed(1)}h
                  </td>
                  <td className="py-3 px-4 font-mono text-[#94A3B8]">{c.qualifications.join(', ')}</td>
                  <td className="py-3 px-4">
                    <StatusText status={c.hasDutyWarning ? 'WARNING' : c.availability} />
                    {c.warningReason && (
                      <div className="text-[11px] text-[#FCD34D] mt-0.5 max-w-xs">{c.warningReason}</div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
