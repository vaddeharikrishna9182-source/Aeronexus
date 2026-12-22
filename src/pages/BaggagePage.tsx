import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest, formatDateTime } from '../api.ts';
import type { BaggageItem } from '../types.ts';
import { StatusText } from '../components/StatusText.tsx';

export const BaggagePage: React.FC<{ refreshTick: number }> = ({ refreshTick }) => {
  const [items, setItems] = useState<BaggageItem[]>([]);
  const [selected, setSelected] = useState<BaggageItem | null>(null);

  useEffect(() => {
    apiRequest<{ baggage: BaggageItem[] }>('/api/baggage')
      .then((res) => {
        setItems(res.baggage);
      })
      .catch(() => {});
  }, [refreshTick]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-semibold text-[#F8FAFC]">Baggage tracking</h2>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Transfer risk detection across delayed and connecting synthetic baggage records
        </p>
      </div>

      <div className="rounded-xl bg-[#151F30] border border-slate-800/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#101827]/80 text-[#94A3B8] border-b border-slate-800/80">
              <tr>
                <th className="py-3 px-4 font-medium">Baggage tag</th>
                <th className="py-3 px-4 font-medium">Booking</th>
                <th className="py-3 px-4 font-medium">Flight</th>
                <th className="py-3 px-4 font-medium">Location</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Transfer</th>
                <th className="py-3 px-4 font-medium text-right">Timeline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {items.map((b) => (
                <tr key={b.id} className="hover:bg-[#1E2B42]/40 transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-[#F8FAFC]">{b.baggageTag}</td>
                  <td className="py-3 px-4 font-mono text-[#CBD5E1]">{b.bookingReference}</td>
                  <td className="py-3 px-4 font-mono text-[#CBD5E1]">{b.flightNumber}</td>
                  <td className="py-3 px-4 text-[#94A3B8]">{b.handlingLocation}</td>
                  <td className="py-3 px-4">
                    <StatusText status={b.currentStatus} />
                    {b.atRisk && b.riskReason && (
                      <div className="text-[11px] text-[#FCA5A5] mt-0.5 max-w-xs truncate">{b.riskReason}</div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-[#CBD5E1]">
                    {b.transferRequired ? 'Required' : 'Direct'}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelected(b)}
                      className="text-[#06B6D4] hover:underline font-medium"
                    >
                      History
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-xl bg-[#101827] border border-slate-700/70 p-6">
            <div className="flex items-start justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-mono font-semibold text-[#F8FAFC]">{selected.baggageTag}</h3>
                <p className="text-xs text-[#94A3B8]">{selected.bookingReference} · {selected.flightNumber} · {selected.weightKg} kg</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="text-[#94A3B8] hover:text-white p-1" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <ol className="mt-5 space-y-4">
              {selected.history.map((h, i) => (
                <li key={i} className="flex items-start gap-3 text-xs">
                  <span className="font-mono text-[#64748B] whitespace-nowrap">{formatDateTime(h.timestamp)}</span>
                  <div>
                    <StatusText status={h.status} />
                    <div className="text-[#CBD5E1] mt-0.5">{h.location}</div>
                    <div className="text-[#64748B]">{h.note}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
};
