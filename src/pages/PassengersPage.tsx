import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiRequest } from '../api.ts';
import type { FlightItem, PassengerItem } from '../types.ts';
import { StatusText } from '../components/StatusText.tsx';

export const PassengersPage: React.FC<{ refreshTick: number }> = ({ refreshTick }) => {
  const [passengers, setPassengers] = useState<PassengerItem[]>([]);
  const [flights, setFlights] = useState<FlightItem[]>([]);
  const [search, setSearch] = useState('');
  const [flightFilter, setFlightFilter] = useState('ALL');
  const [piiMasked, setPiiMasked] = useState(false);

  useEffect(() => {
    apiRequest<{ flights: FlightItem[] }>('/api/flights?limit=50')
      .then((r) => setFlights(r.flights))
      .catch(() => {});
  }, [refreshTick]);

  useEffect(() => {
    const params = new URLSearchParams({ flightId: flightFilter, search });
    apiRequest<{ passengers: PassengerItem[]; piiMasked: boolean }>(
      `/api/passengers?${params.toString()}`,
    )
      .then((res) => {
        setPassengers(res.passengers);
        setPiiMasked(res.piiMasked);
      })
      .catch(() => {});
  }, [flightFilter, search, refreshTick]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#F8FAFC]">Passenger management</h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Synthetic demonstration manifest · {passengers.length} records
            {piiMasked ? ' · Contact PII masked for Viewer role' : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={flightFilter}
            onChange={(e) => setFlightFilter(e.target.value)}
            className="h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 text-xs text-[#F8FAFC]"
          >
            <option value="ALL">All flights</option>
            {flights.map((f) => (
              <option key={f.id} value={f.id}>{f.flightNumber}</option>
            ))}
          </select>
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, booking ref, seat…"
              className="h-9 pl-9 pr-3 w-56 rounded-lg bg-[#101827] border border-slate-700 text-xs text-[#F8FAFC] placeholder-[#64748B]"
            />
          </div>
        </div>
      </div>

      <div className="rounded-xl bg-[#151F30] border border-slate-800/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#101827]/80 text-[#94A3B8] border-b border-slate-800/80">
              <tr>
                <th className="py-3 px-4 font-medium">Passenger</th>
                <th className="py-3 px-4 font-medium">Booking</th>
                <th className="py-3 px-4 font-medium">Flight</th>
                <th className="py-3 px-4 font-medium">Seat</th>
                <th className="py-3 px-4 font-medium">Contact</th>
                <th className="py-3 px-4 font-medium">Boarding</th>
                <th className="py-3 px-4 font-medium">Connection</th>
                <th className="py-3 px-4 font-medium">Assistance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {passengers.map((p) => (
                <tr key={p.id} className="hover:bg-[#1E2B42]/40 transition-colors">
                  <td className="py-3 px-4 font-medium text-[#F8FAFC] whitespace-nowrap">{p.name}</td>
                  <td className="py-3 px-4 font-mono text-[#CBD5E1]">{p.bookingReference}</td>
                  <td className="py-3 px-4 font-mono text-[#CBD5E1]">
                    {p.flightNumber}
                    {p.flightDelayMinutes > 0 && (
                      <span className="ml-1.5 text-[#F59E0B]">+{p.flightDelayMinutes}m</span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-[#94A3B8]">{p.seatNumber}</td>
                  <td className="py-3 px-4 font-mono text-[#64748B] text-[11px]">{p.contactEmail}</td>
                  <td className="py-3 px-4"><StatusText status={p.boardingStatus} /></td>
                  <td className="py-3 px-4">
                    {p.connectionFlightNumber ? (
                      <span className={p.connectionAtRisk ? 'text-[#EF4444] font-medium' : 'text-[#94A3B8]'}>
                        {p.connectionFlightNumber} {p.connectionAtRisk ? '(Risk)' : `(${p.adjustedConnectionMinutes}m)`}
                      </span>
                    ) : (
                      <span className="text-[#64748B]">Direct</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-[#CBD5E1]">{p.specialAssistance ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
