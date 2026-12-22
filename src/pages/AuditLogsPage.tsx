import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiRequest, formatDateTime } from '../api.ts';
import type { AuditLogItem } from '../types.ts';
import { StatusText } from '../components/StatusText.tsx';

const CATEGORIES = ['ALL', 'AUTH', 'SIMULATION', 'AGENT', 'RECOVERY', 'NOTIFICATION', 'CHECKIN', 'DATA_SYNC', 'SETTINGS'];

export const AuditLogsPage: React.FC<{ refreshTick: number }> = ({ refreshTick }) => {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [category, setCategory] = useState('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const params = new URLSearchParams({ category, search });
    apiRequest<{ logs: AuditLogItem[] }>(`/api/audit-logs?${params.toString()}`)
      .then((res) => setLogs(res.logs))
      .catch(() => {});
  }, [category, search, refreshTick]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#F8FAFC]">Audit logs</h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Traceable operational, security, simulation, agent, and approval history
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 text-xs text-[#F8FAFC]"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c === 'ALL' ? 'All categories' : c.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search action or actor…"
              className="h-9 pl-9 pr-3 w-56 rounded-lg bg-[#101827] border border-slate-700 text-xs text-[#F8FAFC] placeholder-[#64748B]"
            />
          </div>
        </div>
      </div>

      <div className="rounded-xl bg-[#151F30] border border-slate-800/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#101827]/80 text-[#94A3B8] border-b border-slate-800">
              <tr>
                <th className="py-3 px-4 font-medium">Timestamp</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Action</th>
                <th className="py-3 px-4 font-medium">Actor</th>
                <th className="py-3 px-4 font-medium">Outcome</th>
                <th className="py-3 px-4 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-[#1E2B42]/40 transition-colors">
                  <td className="py-3 px-4 font-mono tabular-nums text-[#94A3B8] whitespace-nowrap">
                    {formatDateTime(l.timestamp)}
                  </td>
                  <td className="py-3 px-4 font-mono text-[#CBD5E1]">{l.category}</td>
                  <td className="py-3 px-4 font-mono text-[#F8FAFC] whitespace-nowrap">{l.action}</td>
                  <td className="py-3 px-4 text-[#94A3B8]">{l.actorEmail}</td>
                  <td className="py-3 px-4"><StatusText status={l.outcome} /></td>
                  <td className="py-3 px-4 text-[#94A3B8] max-w-md">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
