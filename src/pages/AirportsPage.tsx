import React, { useEffect, useState } from 'react';
import { Cloud, Wind, Eye, Plus } from 'lucide-react';
import { apiRequest } from '../api.ts';
import type { AirportItem, PageId, UserRole, WeatherItem } from '../types.ts';
import { StatusText } from '../components/StatusText.tsx';

const APRON_IMAGE = '/src/assets/images/airport_apron_overview_1797920132543.jpg';

interface AirportsPageProps {
  airports: AirportItem[];
  selectedAirportId: string;
  onSelectAirport: (id: string) => void;
  onAirportsChanged: () => void;
  onNavigate: (page: PageId) => void;
  userRole: UserRole;
  refreshTick: number;
}

export const AirportsPage: React.FC<AirportsPageProps> = ({
  airports,
  selectedAirportId,
  onSelectAirport,
  onAirportsChanged,
  onNavigate,
  userRole,
  refreshTick,
}) => {
  const [weatherByAirport, setWeatherByAirport] = useState<Record<string, WeatherItem>>({});
  const [weatherLoading, setWeatherLoading] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState<'ALL' | 'HUBS' | 'INDIA' | 'INTL'>('ALL');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    code: '',
    icao: '',
    name: '',
    city: '',
    state: '',
    latitude: '12.9716',
    longitude: '77.5946',
    terminals: 'T1, T2',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadAirportWeather = (airportId: string) => {
    setWeatherLoading((prev) => ({ ...prev, [airportId]: true }));
    apiRequest<{ weather: WeatherItem }>(`/api/weather/${encodeURIComponent(airportId)}`)
      .then((r) => {
        setWeatherByAirport((prev) => ({ ...prev, [airportId]: r.weather }));
      })
      .catch(() => {
        // Leave unset so user can retry on demand
      })
      .finally(() => {
        setWeatherLoading((prev) => ({ ...prev, [airportId]: false }));
      });
  };

  useEffect(() => {
    let active = true;
    const priorityCodes = new Set(['HYD', 'BOM', 'VTZ', 'DEL', 'BLR', 'MAA']);
    const targets = airports.filter(
      (a) => a.id === selectedAirportId || priorityCodes.has(a.code),
    );
    Promise.all(
      targets.map((a) =>
        apiRequest<{ weather: WeatherItem }>(`/api/weather/${encodeURIComponent(a.id)}`)
          .then((r) => [a.id, r.weather] as const)
          .catch(() => null),
      ),
    ).then((entries) => {
      if (!active) return;
      setWeatherByAirport((prev) => {
        const next = { ...prev };
        for (const e of entries) {
          if (e) next[e[0]] = e[1];
        }
        return next;
      });
    });
    return () => {
      active = false;
    };
  }, [airports, selectedAirportId, refreshTick]);

  const filteredAirports = airports.filter((a) => {
    if (regionFilter === 'HUBS' && (a.stats?.totalFlights ?? 0) === 0 && !['HYD', 'BOM', 'VTZ', 'DEL', 'BLR', 'MAA', 'CCU', 'COK'].includes(a.code)) {
      return false;
    }
    if (regionFilter === 'INDIA' && a.country !== 'India') return false;
    if (regionFilter === 'INTL' && a.country === 'India') return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      a.code.toLowerCase().includes(q) ||
      a.icao.toLowerCase().includes(q) ||
      a.name.toLowerCase().includes(q) ||
      a.city.toLowerCase().includes(q) ||
      a.state.toLowerCase().includes(q) ||
      a.country.toLowerCase().includes(q)
    );
  });

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await apiRequest('/api/airports', {
        method: 'POST',
        body: JSON.stringify({
          code: form.code,
          icao: form.icao,
          name: form.name,
          city: form.city,
          state: form.state,
          country: 'India',
          latitude: Number(form.latitude),
          longitude: Number(form.longitude),
          terminals: form.terminals.split(',').map((t) => t.trim()).filter(Boolean),
          runwayCount: 2,
        }),
      });
      setShowAdd(false);
      setForm({ code: '', icao: '', name: '', city: '', state: '', latitude: '', longitude: '', terminals: 'T1' });
      onAirportsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register airport.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Subtle twilight header banner */}
      <div className="relative rounded-xl overflow-hidden border border-slate-800/80 min-h-[168px] flex items-end p-6">
        <img
          src={APRON_IMAGE}
          alt="Airport apron with parked commercial aircraft at twilight"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#080D18] via-[#080D18]/70 to-[#080D18]/30" />
        <div className="relative z-10 w-full flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-white">Airport digital twin network</h2>
            <p className="mt-1 text-sm text-slate-300">
              {airports.length} airports ({airports.filter((a) => a.country === 'India').length} across India &amp;{' '}
              {airports.filter((a) => a.country !== 'India').length} international hubs) with live Open-Meteo weather
            </p>
          </div>
          {userRole === 'ADMIN' && (
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" /> Register airport
            </button>
          )}
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleRegister}
          className="rounded-xl bg-[#151F30] border border-slate-700/70 p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-[#F8FAFC]">Register new airport</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <input required maxLength={4} placeholder="IATA Code (e.g. BLR)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 text-white" />
            <input required maxLength={4} placeholder="ICAO Code (e.g. VOBL)" value={form.icao} onChange={(e) => setForm({ ...form, icao: e.target.value })} className="h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 text-white" />
            <input required placeholder="Airport name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 text-white sm:col-span-2" />
            <input required placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 text-white" />
            <input required placeholder="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 text-white" />
            <input required type="number" step="0.0001" placeholder="Latitude" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} className="h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 text-white" />
            <input required type="number" step="0.0001" placeholder="Longitude" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} className="h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 text-white" />
          </div>
          {error && <p className="text-xs text-[#FCA5A5]">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-xs text-[#CBD5E1] border border-slate-700 rounded-lg">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg">{saving ? 'Saving…' : 'Save airport'}</button>
          </div>
        </form>
      )}

      {/* Search & Region Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search IATA, ICAO, airport, city, state…"
          className="h-9 w-full sm:w-80 px-3 rounded-lg bg-[#101827] border border-slate-700/80 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#06B6D4]"
        />
        <div className="flex items-center gap-1.5 text-xs">
          {(
            [
              { id: 'ALL', label: `All (${airports.length})` },
              { id: 'HUBS', label: 'Active hubs' },
              { id: 'INDIA', label: `India (${airports.filter((a) => a.country === 'India').length})` },
              { id: 'INTL', label: `Intl (${airports.filter((a) => a.country !== 'India').length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRegionFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg border transition-colors ${
                regionFilter === tab.id
                  ? 'bg-[#2563EB] border-[#2563EB] text-white font-medium'
                  : 'bg-[#101827] border-slate-800 text-[#94A3B8] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Airport Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {filteredAirports.map((a) => {
          const w = weatherByAirport[a.id];
          const isWeatherLoading = Boolean(weatherLoading[a.id]);
          const isSelected = selectedAirportId === a.id;
          return (
            <article
              key={a.id}
              className={`rounded-xl bg-[#151F30] border p-5 flex flex-col justify-between transition-colors ${
                isSelected ? 'border-[#06B6D4]' : 'border-slate-800/80'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono text-xl font-semibold text-[#F8FAFC]">
                      {a.code}
                      <span className="ml-2 text-xs text-[#64748B] font-normal">{a.icao}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-medium text-[#CBD5E1]">{a.name}</h3>
                    <div className="mt-1 text-xs text-[#64748B]">
                      {a.city}, {a.state} · {a.terminals.join(', ')} · {a.runwayCount} runways
                    </div>
                  </div>
                  <StatusText status={a.operationalStatus} className="text-xs" />
                </div>

                {/* Stats Row */}
                <dl className="mt-5 grid grid-cols-2 gap-y-3 gap-x-4 pt-4 border-t border-slate-800/70 text-xs">
                  <div>
                    <dt className="text-[#64748B]">Total flights</dt>
                    <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#F8FAFC]">
                      {a.stats?.totalFlights ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Delayed</dt>
                    <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#F59E0B]">
                      {a.stats?.delayedFlights ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Active disruptions</dt>
                    <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#EF4444]">
                      {a.stats?.activeDisruptions ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Available gates</dt>
                    <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#22C55E]">
                      {a.stats?.availableGates ?? 0}/{a.stats?.totalGates ?? 0}
                    </dd>
                  </div>
                </dl>

                {/* Weather Block */}
                <div className="mt-5 pt-4 border-t border-slate-800/70 text-xs">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-[#CBD5E1]">Live weather</span>
                    {w ? (
                      <StatusText status={w.operationalRisk} label={`${w.operationalRisk} Risk`} />
                    ) : (
                      <button
                        type="button"
                        onClick={() => loadAirportWeather(a.id)}
                        disabled={isWeatherLoading}
                        className="text-[#06B6D4] hover:underline disabled:opacity-50"
                      >
                        {isWeatherLoading ? 'Loading…' : 'Load weather'}
                      </button>
                    )}
                  </div>
                  {w && w.status === 'AVAILABLE' ? (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[#94A3B8]">
                      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[#F8FAFC]">
                        <Cloud className="w-3.5 h-3.5 text-[#06B6D4]" />
                        {w.temperatureC?.toFixed(1) ?? '—'}°C · {w.conditionLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Wind className="w-3.5 h-3.5" />
                        {w.windSpeedKmh?.toFixed(0) ?? '—'} km/h
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Eye className="w-3.5 h-3.5" />
                        {w.visibilityMeters ? `${Math.round(w.visibilityMeters / 1000)} km` : '—'}
                      </span>
                    </div>
                  ) : (
                    <p className="text-[#64748B]">
                      {w?.errorMessage || 'On-demand Open-Meteo conditions available.'}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSelectAirport(a.id);
                    onNavigate('dashboard');
                  }}
                  className="flex-1 py-2 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white transition-colors"
                >
                  Focus {a.code}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectAirport(a.id);
                    onNavigate('map');
                  }}
                  className="py-2 px-3 rounded-lg bg-[#101827] hover:bg-[#1E2B42] border border-slate-700/70 text-xs font-medium text-[#CBD5E1] transition-colors"
                >
                  Map
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
