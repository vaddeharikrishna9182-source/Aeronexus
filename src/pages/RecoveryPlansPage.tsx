import React, { useEffect, useState } from 'react';
import { Check, Download, X } from 'lucide-react';
import { apiRequest, downloadJson, formatDateTime } from '../api.ts';
import type { RecoveryPlanItem, UserRole } from '../types.ts';
import { StatusText } from '../components/StatusText.tsx';
import { ConfirmModal } from '../components/ConfirmModal.tsx';

interface RecoveryPlansPageProps {
  selectedAirportId: string;
  userRole: UserRole;
  refreshTick: number;
}

export const RecoveryPlansPage: React.FC<RecoveryPlansPageProps> = ({
  selectedAirportId,
  userRole,
  refreshTick,
}) => {
  const [plans, setPlans] = useState<RecoveryPlanItem[]>([]);
  const [selected, setSelected] = useState<RecoveryPlanItem | null>(null);
  const [decision, setDecision] = useState<'approve' | 'reject' | null>(null);
  const [decisionNotes, setDecisionNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const canApprove = userRole === 'ADMIN' || userRole === 'OPERATOR';

  const load = async () => {
    try {
      const res = await apiRequest<{ plans: RecoveryPlanItem[] }>(
        `/api/recovery?airportId=${encodeURIComponent(selectedAirportId)}`,
      );
      setPlans(res.plans);
      if (res.plans.length > 0 && !selected) {
        setSelected(res.plans[0]);
      } else if (selected) {
        const updated = res.plans.find((p) => p.recovery_id === selected.recovery_id);
        if (updated) setSelected(updated);
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load recovery plans.');
    }
  };

  useEffect(() => {
    void load();
  }, [selectedAirportId, refreshTick]);

  const submitDecision = async () => {
    if (!selected || !decision) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ plan: RecoveryPlanItem }>(
        `/api/recovery/${encodeURIComponent(selected.recovery_id)}/${decision}`,
        { method: 'POST', body: JSON.stringify({ notes: decisionNotes.trim() || undefined }) },
      );
      setSelected(res.plan);
      setPlans((prev) => prev.map((p) => (p.recovery_id === res.plan.recovery_id ? res.plan : p)));
      setFeedback(`Recovery plan ${res.plan.recovery_id} marked ${res.plan.approval_status} and recorded in audit logs.`);
      setDecision(null);
      setDecisionNotes('');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to record approval decision.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#F8FAFC]">Recovery plans</h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Schema-validated AI recovery recommendations requiring authorised human approval
          </p>
        </div>
        {selected && (
          <button
            type="button"
            onClick={() => downloadJson(`${selected.recovery_id}.json`, selected)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#CBD5E1] bg-[#151F30] hover:bg-[#1E2B42] border border-slate-700/80 rounded-lg transition-colors"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
        )}
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-[#22C55E]/10 border border-[#22C55E]/30 text-xs text-[#86EFAC]">
          {feedback}
        </div>
      )}

      {plans.length === 0 ? (
        <div className="rounded-xl bg-[#151F30] border border-slate-800/80 p-10 text-center text-sm text-[#64748B]">
          No recovery plans generated yet. Run the six-agent pipeline from Disruptions or AI Agent Centre.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Plan List */}
          <div className="lg:col-span-4 rounded-xl bg-[#151F30] border border-slate-800/80 overflow-hidden self-start">
            <div className="px-5 py-3.5 border-b border-slate-800/80 text-xs font-semibold text-[#CBD5E1]">
              Generated plans ({plans.length})
            </div>
            <div className="divide-y divide-slate-800/60 max-h-[620px] overflow-y-auto">
              {plans.map((p) => (
                <button
                  key={p.recovery_id}
                  type="button"
                  onClick={() => setSelected(p)}
                  className={`w-full text-left px-5 py-4 hover:bg-[#1E2B42]/50 transition-colors text-xs ${
                    selected?.recovery_id === p.recovery_id ? 'bg-[#1E2B42]/70' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[#F8FAFC]">{p.flight_number}</span>
                    <StatusText status={p.severity} />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[#94A3B8]">
                    <span className="font-mono">{p.recovery_id}</span>
                    <StatusText status={p.approval_status} />
                  </div>
                  <div className="mt-1 text-[11px] text-[#64748B]">
                    {p.airport_code} · {formatDateTime(p.created_at)}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Plan Detail */}
          {selected && (
            <div className="lg:col-span-8 rounded-xl bg-[#151F30] border border-slate-800/80 p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-3">
                    <h3 className="text-xl font-mono font-semibold text-[#F8FAFC]">
                      {selected.recovery_id}
                    </h3>
                    <StatusText status={selected.approval_status} className="text-sm" />
                  </div>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    {selected.flight_number} ({selected.airport_code}) · {selected.disruption_type.replace(/_/g, ' ')} · Model: {selected.model_used || 'N/A'}
                  </p>
                </div>

                {canApprove && (selected.approval_status === 'PENDING_APPROVAL' || selected.approval_status === 'INCOMPLETE') && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDecision('reject')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#FCA5A5] bg-[#EF4444]/12 hover:bg-[#EF4444]/20 border border-[#EF4444]/40 rounded-lg transition-colors"
                    >
                      <X className="w-3.5 h-3.5" /> Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => setDecision('approve')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#22C55E] hover:bg-[#16A34A] rounded-lg transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve
                    </button>
                  </div>
                )}
              </div>

              {selected.ai_synthesis_status === 'FAILED_FALLBACK_DETERMINISTIC' && (
                <div className="p-3 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-xs text-[#FCD34D]">
                  AI synthesis failed ({selected.ai_error}). Deterministic operational impact is preserved honestly without fabricated AI actions.
                </div>
              )}

              <div>
                <h4 className="text-xs font-semibold text-[#CBD5E1] mb-1.5">Executive summary</h4>
                <p className="text-sm text-[#E2E8F0] leading-relaxed">{selected.summary}</p>
              </div>

              {/* Impact Breakdown */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-800/80">
                {(
                  [
                    ['Flight impact', selected.impact_analysis.flight_impact],
                    ['Passenger impact', selected.impact_analysis.passenger_impact],
                    ['Gate impact', selected.impact_analysis.gate_impact],
                    ['Baggage impact', selected.impact_analysis.baggage_impact],
                    ['Crew impact', selected.impact_analysis.crew_impact],
                  ] as const
                ).map(([label, items]) => (
                  <div key={label}>
                    <h5 className="font-semibold text-[#CBD5E1] mb-1">{label}</h5>
                    {items.length === 0 ? (
                      <p className="text-[#64748B]">No specific impacts noted.</p>
                    ) : (
                      <ul className="space-y-1 text-[#94A3B8] list-disc list-inside">
                        {items.map((it, i) => (
                          <li key={i}>{it}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>

              {/* Recommended Actions */}
              <div className="pt-4 border-t border-slate-800/80">
                <h4 className="text-xs font-semibold text-[#CBD5E1] mb-3">Recommended operational actions</h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#101827]/70 text-[#94A3B8] border-b border-slate-800">
                      <tr>
                        <th className="py-2 px-3 font-medium">Priority</th>
                        <th className="py-2 px-3 font-medium">Dept</th>
                        <th className="py-2 px-3 font-medium">Action & reasoning</th>
                        <th className="py-2 px-3 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {selected.recommended_actions.map((act) => (
                        <tr key={act.action_id}>
                          <td className="py-2.5 px-3"><StatusText status={act.priority} /></td>
                          <td className="py-2.5 px-3 font-mono text-[#CBD5E1] whitespace-nowrap">{act.department}</td>
                          <td className="py-2.5 px-3 text-[#F8FAFC]">
                            <div>{act.action}</div>
                            <div className="text-[11px] text-[#64748B] mt-0.5">{act.reason}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right"><StatusText status={act.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-800/80 text-xs">
                <div>
                  <h5 className="font-semibold text-[#CBD5E1] mb-1">Assumptions</h5>
                  <ul className="space-y-1 text-[#94A3B8] list-disc list-inside">
                    {selected.assumptions.map((a, i) => <li key={i}>{a}</li>)}
                  </ul>
                </div>
                <div>
                  <h5 className="font-semibold text-[#CBD5E1] mb-1">Missing information</h5>
                  {selected.missing_information.length === 0 ? (
                    <p className="text-[#64748B]">None flagged.</p>
                  ) : (
                    <ul className="space-y-1 text-[#F59E0B] list-disc list-inside">
                      {selected.missing_information.map((m, i) => <li key={i}>{m}</li>)}
                    </ul>
                  )}
                </div>
              </div>

              {selected.approved_by && (
                <div className="pt-3 border-t border-slate-800 text-xs text-[#94A3B8]">
                  Decision recorded by <span className="text-[#F8FAFC]">{selected.approved_by}</span> on {formatDateTime(selected.approved_at)}
                  {selected.approval_notes ? ` — "${selected.approval_notes}"` : ''}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={decision !== null}
        title={decision === 'approve' ? 'Approve recovery plan' : 'Reject recovery plan'}
        description="Your decision will be recorded in the immutable AeroNexus audit log with your user identity and timestamp."
        confirmLabel={decision === 'approve' ? 'Confirm approval' : 'Confirm rejection'}
        variant={decision === 'reject' ? 'danger' : 'primary'}
        busy={busy}
        onConfirm={submitDecision}
        onCancel={() => setDecision(null)}
      >
        <textarea
          rows={3}
          value={decisionNotes}
          onChange={(e) => setDecisionNotes(e.target.value)}
          placeholder="Optional operator rationale or coordination note…"
          className="w-full p-3 rounded-lg bg-[#080D18] border border-slate-700 text-xs text-[#F8FAFC] placeholder-[#64748B]"
        />
      </ConfirmModal>
    </div>
  );
};
