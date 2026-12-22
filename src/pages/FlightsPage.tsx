import React, { useEffect, useState } from 'react';
import { ArrowUpDown, Search, X } from 'lucide-react';
import { apiRequest, formatTimeShort } from '../api.ts';
import type { FlightItem } from '../types.ts';
import { StatusText } from '../components/StatusText.tsx';

interface FlightsPageProps {
  selectedAirportId: string;
  refreshTick: number;
}

interface FlightDetailsResponse {
  flight: FlightItem;
  passengerSummary: { total: number; connecting: number; missedConnectionRisk: number; specialAssistance: number };
  baggageSummary: { total: number; atRisk: number; transfer: number };
  alternativeGates: Array<{ id: string; gateNumber: string; terminal: string }>;
  crew: Array<{ id: string; name: string; role: string; availability: string; hasDutyWarning: boolean; warningReason: string | null }>;
}

const STATUS_FILTERS = ['ALL', 'SCHEDULED', 'BOARDING', 'IN_FLIGHT', 'DELAYED', 'CANCELLED', 'DIVERTED', 'LANDED'];

export const FlightsPage: React.FC<FlightsPageProps> = ({ selectedAirportId, refreshTick }) => {
  const [flights, setFlights] = useState<FlightItem[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'scheduledDeparture' | 'delayMinutes' | 'flightNumber'>('scheduledDeparture');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [detail, setDetail] = useState<FlightDetailsResponse | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({
      airportId: selectedAirportId,
      status: statusFilter,
      search,
      sortBy,
      sortDir,
      page: String(page),
      limit: '12',
    });
    apiRequest<{
      flights: FlightItem[];
      pagination: { total: number; totalPages: number };
      lastUpdated: string;
    }>(`/api/flights?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setFlights(res.flights);
        setTotal(res.pagination.total);
        setTotalPages(res.pagination.totalPages);
        setLastUpdated(res.lastUpdated);
      })
      .catch(() => {
        if (!active) return;
        setFlights([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedAirportId, statusFilter, search, sortBy, sortDir, page, refreshTick]);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'delayMinutes' ? 'desc' : 'asc');
    }
  };

  const openDetails = async (id: string) => {
    const res = await apiRequest<FlightDetailsResponse>(`/api/flights/${encodeURIComponent(id)}`);
    setDetail(res);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#F8FAFC]">Live flight monitoring</h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Synthetic schedule table · {total} flights tracked
            {lastUpdated ? ` · Updated ${formatTimeShort(lastUpdated)}` : ''}
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search flight, airline, route…"
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#101827] border border-slate-700/80 text-xs text-[#F8FAFC] placeholder-[#64748B] focus:outline-none focus:border-[#06B6D4]"
          />
        </div>
      </div>

      {/* Interactive Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#101827] border border-slate-800/80 rounded-lg overflow-x-auto">
        {STATUS_FILTERS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => {
              setPage(1);
              setStatusFilter(s);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === s
                ? 'bg-[#1E2B42] text-[#F8FAFC]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            {s === 'ALL' ? 'All statuses' : s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).replace(/ /g, ' ')}
          </button>
        ))}
      </div>

      {/* Data Table */}
      <div className="rounded-xl bg-[#151F30] border border-slate-800/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#101827]/80 text-[#94A3B8] border-b border-slate-800/80">
              <tr>
                <th className="py-3 px-4 font-medium">
                  <button type="button" onClick={() => toggleSort('flightNumber')} className="inline-flex items-center gap-1 hover:text-white">
                    Flight <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 font-medium">Airline</th>
                <th className="py-3 px-4 font-medium">Route</th>
                <th className="py-3 px-4 font-medium">
                  <button type="button" onClick={() => toggleSort('scheduledDeparture')} className="inline-flex items-center gap-1 hover:text-white">
                    STD <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 font-medium">ETD</th>
                <th className="py-3 px-4 font-medium">ETA</th>
                <th className="py-3 px-4 font-medium">Gate</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">
                  <button type="button" onClick={() => toggleSort('delayMinutes')} className="inline-flex items-center gap-1 hover:text-white ml-auto">
                    Delay <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 font-medium text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading && flights.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-[#64748B]">
                    Loading flight schedule…
                  </td>
                </tr>
              ) : flights.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-[#64748B]">
                    No flights match the current search or filter.
                  </td>
                </tr>
              ) : (
                flights.map((f) => (
                  <tr key={f.id} className="hover:bg-[#1E2B42]/40 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-[#F8FAFC] whitespace-nowrap">
                      {f.flightNumber}
                    </td>
                    <td className="py-3 px-4 text-[#CBD5E1] whitespace-nowrap">{f.airline}</td>
                    <td className="py-3 px-4 font-mono text-[#CBD5E1] whitespace-nowrap">
                      {f.originCode} → {f.destinationCode}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#94A3B8]">
                      {formatTimeShort(f.scheduledDeparture)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#F8FAFC]">
                      {formatTimeShort(f.estimatedDeparture)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#94A3B8]">
                      {formatTimeShort(f.estimatedArrival)}
                    </td>
                    <td className="py-3 px-4 font-mono text-[#CBD5E1]">
                      {f.gateNumber ?? '—'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={f.status} />
                    </td>
                    <td className={`py-3 px-4 font-mono tabular-nums text-right ${f.delayMinutes > 0 ? 'text-[#F59E0B] font-medium' : 'text-[#64748B]'}`}>
                      {f.delayMinutes > 0 ? `+${f.delayMinutes}m` : '0m'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openDetails(f.id)}
                        className="text-[#06B6D4] hover:underline font-medium"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-[#94A3B8]">
          <span>
            Page {page} of {totalPages} · {total} records
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1 rounded border border-slate-700/80 hover:bg-[#1E2B42] disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 rounded border border-slate-700/80 hover:bg-[#1E2B42] disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Flight Details Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl rounded-xl bg-[#101827] border border-slate-700/70 p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-3">
                  <h3 className="text-xl font-mono font-semibold text-[#F8FAFC]">
                    {detail.flight.flightNumber}
                  </h3>
                  <StatusText status={detail.flight.status} className="text-sm" />
                </div>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  {detail.flight.airline} · {detail.flight.originCode} → {detail.flight.destinationCode} · {detail.flight.aircraftType} ({detail.flight.aircraftRegistration ?? 'No reg'}) · Synthetic schedule
                </p>
              </div>
              <button type="button" onClick={() => setDetail(null)} className="text-[#94A3B8] hover:text-white p-1" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <div className="text-[#64748B]">Gate / Terminal</div>
                <div className="mt-1 font-mono text-[#F8FAFC]">
                  {detail.flight.gateNumber ?? 'Unassigned'} · {detail.flight.terminal ?? '—'}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">Delay duration</div>
                <div className="mt-1 font-mono text-[#F59E0B]">{detail.flight.delayMinutes} min</div>
              </div>
              <div>
                <div className="text-[#64748B]">Passengers</div>
                <div className="mt-1 font-mono text-[#F8FAFC]">
                  {detail.passengerSummary.total} ({detail.passengerSummary.missedConnectionRisk} at risk)
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">Baggage</div>
                <div className="mt-1 font-mono text-[#F8FAFC]">
                  {detail.baggageSummary.total} ({detail.baggageSummary.atRisk} at risk)
                </div>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-800">
              <h4 className="text-xs font-semibold text-[#CBD5E1] mb-2">Assigned crew</h4>
              {detail.crew.length === 0 ? (
                <p className="text-xs text-[#64748B]">No crew records linked to this flight.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {detail.crew.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2 text-[#CBD5E1]">
                      <span>{c.name} · {c.role.replace(/_/g, ' ')}</span>
                      <StatusText status={c.hasDutyWarning ? 'WARNING' : c.availability} label={c.hasDutyWarning ? 'Duty Warning' : undefined} />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-800">
              <h4 className="text-xs font-semibold text-[#CBD5E1] mb-2">Compatible alternative gates</h4>
              <p className="text-xs text-[#94A3B8]">
                {detail.alternativeGates.length > 0
                  ? detail.alternativeGates.map((g) => `${g.gateNumber} (${g.terminal})`).join(' · ')
                  : 'No compatible unoccupied alternative gates available right now.'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
