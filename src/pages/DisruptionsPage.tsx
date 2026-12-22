import React, { useEffect, useState } from 'react';
import { RotateCcw, Play, AlertTriangle } from 'lucide-react';
import { apiRequest, formatDateTime } from '../api.ts';
import type { DisruptionItem, FlightItem, UserRole } from '../types.ts';
import { StatusText } from '../components/StatusText.tsx';
import { ConfirmModal } from '../components/ConfirmModal.tsx';

interface DisruptionsPageProps {
  selectedAirportId: string;
  userRole: UserRole;
  refreshTick: number;
  onDataChanged: () => void;
  onTriggerAgents: (disruptionId: string) => void;
}

const SCENARIOS = [
  { id: 'DELAY_30', label: '30-minute delay' },
  { id: 'DELAY_60', label: '60-minute delay' },
  { id: 'DELAY_90', label: '90-minute delay' },
  { id: 'CANCELLATION', label: 'Flight cancellation' },
  { id: 'DIVERSION', label: 'Flight diversion' },
  { id: 'SEVERE_WEATHER', label: 'Severe weather watch' },
  { id: 'GATE_UNAVAILABLE', label: 'Gate unavailability' },
  { id: 'CREW_UNAVAILABLE', label: 'Crew unavailability' },
] as const;

export const DisruptionsPage: React.FC<DisruptionsPageProps> = ({
  selectedAirportId,
  userRole,
  refreshTick,
  onDataChanged,
  onTriggerAgents,
}) => {
  const [disruptions, setDisruptions] = useState<DisruptionItem[]>([]);
  const [flights, setFlights] = useState<FlightItem[]>([]);
  const [flightId, setFlightId] = useState('');
  const [scenario, setScenario] = useState<(typeof SCENARIOS)[number]['id']>('DELAY_60');
  const [notes, setNotes] = useState('');
  const [confirmSim, setConfirmSim] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canMutate = userRole === 'ADMIN' || userRole === 'OPERATOR';

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<{ disruptions: DisruptionItem[] }>(
        `/api/disruptions?airportId=${encodeURIComponent(selectedAirportId)}`,
      ),
      apiRequest<{ flights: FlightItem[] }>(
        `/api/flights?airportId=${encodeURIComponent(selectedAirportId)}&limit=50`,
      ),
    ]).then(([d, f]) => {
      if (!active) return;
      setDisruptions(d.disruptions);
      setFlights(f.flights);
      if (f.flights.length > 0 && !f.flights.some((fl) => fl.id === flightId)) {
        setFlightId(f.flights[0].id);
      }
    }).catch((err) => {
      if (!active) return;
      setError(err instanceof Error ? err.message : 'Unable to load disruptions.');
    });
    return () => {
      active = false;
    };
  }, [selectedAirportId, refreshTick]);

  const handleRunSimulation = async () => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ disruption: DisruptionItem }>('/api/disruptions/simulate', {
        method: 'POST',
        body: JSON.stringify({ flightId, scenario, notes: notes.trim() || undefined }),
      });
      setConfirmSim(false);
      setNotes('');
      setFeedback(`Simulated ${res.disruption.disruptionType.replace(/_/g, ' ')} created (${res.disruption.id}).`);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetAll = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ clearedSimulations: number }>('/api/disruptions/reset-all', {
        method: 'POST',
      });
      setConfirmReset(false);
      setFeedback(`Digital twin restored to baseline (${res.clearedSimulations} simulation(s) cleared).`);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#F8FAFC]">Disruption management</h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Deterministic detection queue and isolated what-if scenario simulator
          </p>
        </div>
        {canMutate && (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#CBD5E1] bg-[#151F30] hover:bg-[#1E2B42] border border-slate-700/80 rounded-lg transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset simulations
          </button>
        )}
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-[#22C55E]/10 border border-[#22C55E]/30 text-xs text-[#86EFAC]">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* What-If Simulation Panel */}
      <section className="rounded-xl bg-[#151F30] border border-slate-800/80 p-5">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-[#F8FAFC]">What-if disruption simulator</h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              All scenarios are strictly labeled as simulated data and reversible back to baseline
            </p>
          </div>
          {!canMutate && (
            <span className="text-xs text-[#F59E0B]">Read-only Viewer role</span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="sim-flight" className="block text-xs text-[#94A3B8] mb-1">Target flight</label>
            <select
              id="sim-flight"
              disabled={!canMutate}
              value={flightId}
              onChange={(e) => setFlightId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-[#101827] border border-slate-700 text-xs text-[#F8FAFC]"
            >
              {flights.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.flightNumber} ({f.originCode}→{f.destinationCode}) · {f.status}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sim-scenario" className="block text-xs text-[#94A3B8] mb-1">Scenario</label>
            <select
              id="sim-scenario"
              disabled={!canMutate}
              value={scenario}
              onChange={(e) => setScenario(e.target.value as (typeof SCENARIOS)[number]['id'])}
              className="w-full h-10 px-3 rounded-lg bg-[#101827] border border-slate-700 text-xs text-[#F8FAFC]"
            >
              {SCENARIOS.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sim-notes" className="block text-xs text-[#94A3B8] mb-1">Operator note (optional)</label>
            <input
              id="sim-notes"
              disabled={!canMutate}
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Heavy crosswind test"
              className="w-full h-10 px-3 rounded-lg bg-[#101827] border border-slate-700 text-xs text-[#F8FAFC] placeholder-[#64748B]"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              disabled={!canMutate || !flightId}
              onClick={() => setConfirmSim(true)}
              className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white transition-colors disabled:opacity-40"
            >
              <AlertTriangle className="w-3.5 h-3.5" /> Start simulation
            </button>
          </div>
        </div>
      </section>

      {/* Disruptions Table */}
      <section className="rounded-xl bg-[#151F30] border border-slate-800/80 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80">
          <h3 className="text-sm font-semibold text-[#F8FAFC]">
            Detected disruptions ({disruptions.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#101827]/80 text-[#94A3B8] border-b border-slate-800/80">
              <tr>
                <th className="py-3 px-4 font-medium">ID</th>
                <th className="py-3 px-4 font-medium">Flight</th>
                <th className="py-3 px-4 font-medium">Airport</th>
                <th className="py-3 px-4 font-medium">Type</th>
                <th className="py-3 px-4 font-medium">Severity</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Detected</th>
                <th className="py-3 px-4 font-medium text-right">AI analysis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {disruptions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#64748B]">
                    No disruptions recorded for this airport.
                  </td>
                </tr>
              ) : (
                disruptions.map((d) => (
                  <tr key={d.id} className="hover:bg-[#1E2B42]/40 transition-colors">
                    <td className="py-3 px-4 font-mono text-[#94A3B8] whitespace-nowrap">{d.id}</td>
                    <td className="py-3 px-4 font-mono font-semibold text-[#F8FAFC] whitespace-nowrap">{d.flightNumber}</td>
                    <td className="py-3 px-4 font-mono text-[#CBD5E1]">{d.airportCode}</td>
                    <td className="py-3 px-4 text-[#CBD5E1]">
                      <div>{d.disruptionType.replace(/_/g, ' ')}</div>
                      <div className="text-[11px] text-[#64748B] mt-0.5 max-w-xs truncate">
                        {d.operationalImpact}
                      </div>
                    </td>
                    <td className="py-3 px-4"><StatusText status={d.severity} /></td>
                    <td className="py-3 px-4">
                      <StatusText status={d.status} />
                      <div className="text-[10px] text-[#64748B]">
                        {d.simulationScenario ? 'SIMULATED SCENARIO' : 'SIMULATED DATA'}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#94A3B8] whitespace-nowrap">
                      {formatDateTime(d.detectionTimestamp)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        disabled={!canMutate}
                        onClick={() => onTriggerAgents(d.id)}
                        className="inline-flex items-center gap-1.5 text-[#06B6D4] hover:underline font-medium disabled:opacity-40 whitespace-nowrap"
                      >
                        <Play className="w-3 h-3" /> Analyze
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmModal
        open={confirmSim}
        title="Confirm disruption simulation"
        description={`This creates an isolated simulated ${SCENARIOS.find((s) => s.id === scenario)?.label.toLowerCase()} scenario and updates derived passenger, gate, baggage, and crew impact flags. You can reset back to baseline anytime.`}
        confirmLabel="Run simulation"
        busy={busy}
        onConfirm={handleRunSimulation}
        onCancel={() => setConfirmSim(false)}
      />

      <ConfirmModal
        open={confirmReset}
        title="Reset all simulations"
        description="This restores all flights, gates, crew, baggage, and disruptions back to the baseline digital twin snapshot."
        confirmLabel="Reset to baseline"
        variant="danger"
        busy={busy}
        onConfirm={handleResetAll}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
};
