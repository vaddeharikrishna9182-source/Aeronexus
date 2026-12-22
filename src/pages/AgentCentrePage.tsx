import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Cpu,
  DoorOpen,
  Play,
  Plane,
  UserCheck,
  Users,
  XCircle,
  Loader2,
  Clock,
} from 'lucide-react';
import { apiRequest, formatDateTime } from '../api.ts';
import type { AgentLogItem, AgentRunItem, DisruptionItem, PageId, UserRole } from '../types.ts';
import { StatusText } from '../components/StatusText.tsx';

interface AgentCentrePageProps {
  selectedAirportId: string;
  userRole: UserRole;
  pendingDisruptionId: string | null;
  onClearPendingDisruption: () => void;
  onNavigate: (page: PageId) => void;
}

const AGENT_META: Record<
  string,
  { title: string; role: string; icon: React.ComponentType<{ className?: string }> }
> = {
  FLIGHT_DELAY_AGENT: {
    title: '01. Flight Delay Agent',
    role: 'Schedule deviation, turnaround & downstream impacts',
    icon: Plane,
  },
  PASSENGER_AGENT: {
    title: '02. Passenger Agent',
    role: 'Affected manifest, connections & special assistance',
    icon: Users,
  },
  GATE_AGENT: {
    title: '03. Gate Agent',
    role: 'Deterministic conflicts & aircraft compatibility',
    icon: DoorOpen,
  },
  BAGGAGE_AGENT: {
    title: '04. Baggage Agent',
    role: 'Tag tracking, transfer risk & ramp priority',
    icon: Briefcase,
  },
  CREW_AGENT: {
    title: '05. Crew Agent',
    role: 'Duty-time assumptions, rest windows & standby',
    icon: UserCheck,
  },
  RESOLUTION_AGENT: {
    title: '06. Resolution Agent',
    role: 'Coordinated recovery plan & approval routing',
    icon: Cpu,
  },
};

export const AgentCentrePage: React.FC<AgentCentrePageProps> = ({
  selectedAirportId,
  userRole,
  pendingDisruptionId,
  onClearPendingDisruption,
  onNavigate,
}) => {
  const [disruptions, setDisruptions] = useState<DisruptionItem[]>([]);
  const [runs, setRuns] = useState<AgentRunItem[]>([]);
  const [selectedDisruptionId, setSelectedDisruptionId] = useState('');
  const [activeRun, setActiveRun] = useState<AgentRunItem | null>(null);
  const [selectedLog, setSelectedLog] = useState<AgentLogItem | null>(null);
  const [launching, setLaunching] = useState(false);
  const [geminiStatus, setGeminiStatus] = useState<{ connected: boolean; message: string; latencyMs: number; model: string } | null>(null);
  const [testingGemini, setTestingGemini] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canExecute = userRole === 'ADMIN' || userRole === 'OPERATOR';

  const loadData = async () => {
    const [dRes, rRes] = await Promise.all([
      apiRequest<{ disruptions: DisruptionItem[] }>(
        `/api/disruptions?airportId=${encodeURIComponent(selectedAirportId)}`,
      ),
      apiRequest<{ runs: AgentRunItem[] }>(
        `/api/agents/runs?airportId=${encodeURIComponent(selectedAirportId)}`,
      ),
    ]);
    setDisruptions(dRes.disruptions);
    setRuns(rRes.runs);
    if (dRes.disruptions.length > 0 && !selectedDisruptionId) {
      setSelectedDisruptionId(dRes.disruptions[0].id);
    }
    if (rRes.runs.length > 0 && !activeRun) {
      setActiveRun(rRes.runs[0]);
      setSelectedLog(rRes.runs[0].logs[0] ?? null);
    }
  };

  useEffect(() => {
    loadData().catch((err) => setError(err instanceof Error ? err.message : 'Load failed.'));
  }, [selectedAirportId]);

  // If navigated from another page with a specific disruption to execute
  useEffect(() => {
    if (!pendingDisruptionId || !canExecute) return;
    setSelectedDisruptionId(pendingDisruptionId);
    onClearPendingDisruption();
    void executeWorkflow(pendingDisruptionId);
  }, [pendingDisruptionId]);

  // Live backend polling while a run is actively executing
  useEffect(() => {
    if (!activeRun || activeRun.status !== 'RUNNING') return;
    const timer = setInterval(async () => {
      try {
        const res = await apiRequest<{ run: AgentRunItem }>(
          `/api/agents/status/${encodeURIComponent(activeRun.executionId)}`,
        );
        setActiveRun(res.run);
        setRuns((prev) => prev.map((r) => (r.executionId === res.run.executionId ? res.run : r)));
        if (selectedLog) {
          const updatedLog = res.run.logs.find((l) => l.agentName === selectedLog.agentName);
          if (updatedLog) setSelectedLog(updatedLog);
        }
      } catch {
        // Keep trying on next tick
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [activeRun?.executionId, activeRun?.status]);

  const executeWorkflow = async (disruptionId: string) => {
    if (!disruptionId) return;
    setLaunching(true);
    setError(null);
    try {
      const res = await apiRequest<{ run: AgentRunItem }>(
        `/api/agents/execute/${encodeURIComponent(disruptionId)}`,
        { method: 'POST' },
      );
      setActiveRun(res.run);
      setSelectedLog(res.run.logs[0] ?? null);
      setRuns((prev) => [res.run, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start six-agent pipeline.');
    } finally {
      setLaunching(false);
    }
  };

  const handleTestGemini = async () => {
    setTestingGemini(true);
    setGeminiStatus(null);
    try {
      const res = await apiRequest<{ connected: boolean; message: string; latencyMs: number; model: string }>(
        '/api/agents/test-gemini',
        { method: 'POST' },
      );
      setGeminiStatus(res);
    } catch (err) {
      setGeminiStatus({
        connected: false,
        model: 'unknown',
        latencyMs: 0,
        message: err instanceof Error ? err.message : 'Connection test failed.',
      });
    } finally {
      setTestingGemini(false);
    }
  };

  const renderStatusIcon = (status: string) => {
    if (status === 'COMPLETED') return <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />;
    if (status === 'RUNNING') return <Loader2 className="w-4 h-4 text-[#06B6D4] animate-spin" />;
    if (status === 'FAILED') return <XCircle className="w-4 h-4 text-[#EF4444]" />;
    return <Clock className="w-4 h-4 text-[#64748B]" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#F8FAFC]">Six-agent AI centre</h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Sequential Gemini orchestration backed by deterministic Python-equivalent operational engines
          </p>
        </div>
        {canExecute && (
          <button
            type="button"
            disabled={testingGemini}
            onClick={handleTestGemini}
            className="px-4 py-2 text-xs font-medium text-[#CBD5E1] bg-[#151F30] hover:bg-[#1E2B42] border border-slate-700/80 rounded-lg transition-colors"
          >
            {testingGemini ? 'Testing Gemini…' : 'Test Gemini connection'}
          </button>
        )}
      </div>

      {geminiStatus && (
        <div
          className={`p-3 rounded-lg border text-xs ${
            geminiStatus.connected
              ? 'bg-[#22C55E]/10 border-[#22C55E]/30 text-[#86EFAC]'
              : 'bg-[#EF4444]/10 border-[#EF4444]/30 text-[#FCA5A5]'
          }`}
        >
          Gemini ({geminiStatus.model}): {geminiStatus.message}
          {geminiStatus.connected ? ` (${geminiStatus.latencyMs} ms)` : ''}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* Launch Control */}
      <section className="rounded-xl bg-[#151F30] border border-slate-800/80 p-5 flex flex-wrap items-end gap-4">
        <div className="flex-1 min-w-[240px]">
          <label htmlFor="agent-disruption-select" className="block text-xs text-[#94A3B8] mb-1.5">
            Select disruption for six-agent recovery analysis
          </label>
          <select
            id="agent-disruption-select"
            value={selectedDisruptionId}
            onChange={(e) => setSelectedDisruptionId(e.target.value)}
            className="w-full h-10 px-3 rounded-lg bg-[#101827] border border-slate-700 text-xs text-[#F8FAFC]"
          >
            {disruptions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.flightNumber} ({d.airportCode}) · {d.disruptionType.replace(/_/g, ' ')} · {d.severity}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          disabled={!canExecute || launching || !selectedDisruptionId || activeRun?.status === 'RUNNING'}
          onClick={() => executeWorkflow(selectedDisruptionId)}
          className="h-10 px-5 inline-flex items-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white transition-colors disabled:opacity-40 whitespace-nowrap"
        >
          {launching || activeRun?.status === 'RUNNING' ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Running pipeline…
            </>
          ) : (
            <>
              <Play className="w-4 h-4" /> Execute AI analysis
            </>
          )}
        </button>
        {activeRun?.recoveryId && activeRun.status !== 'RUNNING' && (
          <button
            type="button"
            onClick={() => onNavigate('recovery')}
            className="h-10 px-4 rounded-lg bg-[#101827] hover:bg-[#1E2B42] border border-[#06B6D4]/50 text-xs font-medium text-[#06B6D4] transition-colors whitespace-nowrap"
          >
            View recovery plan
          </button>
        )}
      </section>

      {/* Six-Agent Sequential Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Object.entries(AGENT_META).map(([key, meta], idx) => {
          const Icon = meta.icon;
          const log = activeRun?.logs.find((l) => l.agentName === key);
          const status = log?.status ?? 'PENDING';
          const isSelected = selectedLog?.agentName === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => log && setSelectedLog(log)}
              className={`text-left rounded-xl bg-[#151F30] border p-5 transition-colors flex flex-col justify-between ${
                isSelected
                  ? 'border-[#06B6D4]'
                  : status === 'RUNNING'
                    ? 'border-[#2563EB]'
                    : 'border-slate-800/80 hover:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 text-[#06B6D4] shrink-0" />
                    <h3 className="text-sm font-semibold text-[#F8FAFC]">{meta.title}</h3>
                  </div>
                  {renderStatusIcon(status)}
                </div>
                <p className="mt-2 text-xs text-[#94A3B8]">{meta.role}</p>
                <p className="mt-3 text-xs text-[#CBD5E1] leading-relaxed line-clamp-3">
                  {log?.summary || `Stage ${idx + 1} awaiting execution.`}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-800/70 flex items-center justify-between text-[11px] font-mono text-[#64748B]">
                <StatusText status={status} />
                <span className="tabular-nums">
                  {log?.durationMs !== null && log?.durationMs !== undefined
                    ? `${(log.durationMs / 1000).toFixed(2)}s`
                    : '—'}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Selected Agent Findings & Execution History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 rounded-xl bg-[#151F30] border border-slate-800/80 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              {selectedLog ? AGENT_META[selectedLog.agentName]?.title ?? selectedLog.agentName : 'Agent findings inspector'}
            </h3>
            {selectedLog?.modelUsed && (
              <span className="font-mono text-[11px] text-[#64748B]">{selectedLog.modelUsed}</span>
            )}
          </div>
          {!selectedLog ? (
            <p className="text-xs text-[#64748B]">
              Execute a disruption analysis or select an agent card to inspect verified deterministic findings and AI synthesis.
            </p>
          ) : (
            <div className="space-y-3 text-xs">
              {selectedLog.errorMessage && (
                <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#FCA5A5]">
                  Error: {selectedLog.errorMessage}
                </div>
              )}
              <pre className="p-4 rounded-lg bg-[#080D18] border border-slate-800 overflow-x-auto text-[11px] font-mono text-[#CBD5E1] max-h-[340px]">
                {JSON.stringify(selectedLog.outputFindings, null, 2)}
              </pre>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-xl bg-[#151F30] border border-slate-800/80 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800/80">
            <h3 className="text-sm font-semibold text-[#F8FAFC]">Execution history ({runs.length})</h3>
          </div>
          {runs.length === 0 ? (
            <p className="p-5 text-xs text-[#64748B]">No agent workflow runs recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-800/60 max-h-[380px] overflow-y-auto">
              {runs.map((r) => (
                <button
                  key={r.executionId}
                  type="button"
                  onClick={() => {
                    setActiveRun(r);
                    setSelectedLog(r.logs[0] ?? null);
                  }}
                  className={`w-full text-left px-5 py-3.5 hover:bg-[#1E2B42]/50 transition-colors text-xs ${
                    activeRun?.executionId === r.executionId ? 'bg-[#1E2B42]/70' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-medium text-[#F8FAFC]">{r.executionId}</span>
                    <StatusText status={r.status} />
                  </div>
                  <div className="mt-1 text-[#64748B] font-mono">
                    {r.airportCode} · {formatDateTime(r.startedAt)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
