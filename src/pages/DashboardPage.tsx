import React, { useEffect, useState } from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import { ArrowRight, CloudRain, Wind } from 'lucide-react';
import { apiRequest, formatDateTime } from '../api.ts';
import type { AirportItem, AgentRunItem, DisruptionItem, PageId, WeatherItem } from '../types.ts';
import { StatusText } from '../components/StatusText.tsx';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement);

interface SummaryResponse {
  timestamp: string;
  kpis: {
    totalFlights: number;
    activeFlights: number;
    delayedFlights: number;
    cancelledFlights: number;
    activeDisruptions: number;
    affectedPassengers: number;
    availableGates: number;
    totalGates: number;
    availableCrew: number;
    totalCrew: number;
    atRiskBaggage: number;
  };
  statusCounts: Record<string, number>;
  severityCounts: Record<string, number>;
  recentDisruptions: DisruptionItem[];
  recentAgentRuns: AgentRunItem[];
  recoverySummary: {
    total: number;
    pendingApproval: number;
    approved: number;
    rejected: number;
    incomplete: number;
  };
  delayByFlight: Array<{ flightNumber: string; delayMinutes: number }>;
}

interface DashboardPageProps {
  selectedAirportId: string;
  airports: AirportItem[];
  refreshTick: number;
  onNavigate: (page: PageId) => void;
  onTriggerAgents: (disruptionId: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  selectedAirportId,
  airports,
  refreshTick,
  onNavigate,
  onTriggerAgents,
}) => {
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [weather, setWeather] = useState<WeatherItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const weatherAirportId =
      selectedAirportId === 'ALL' ? airports[0]?.id || 'APT-HYD' : selectedAirportId;

    Promise.all([
      apiRequest<SummaryResponse>(`/api/dashboard/summary?airportId=${encodeURIComponent(selectedAirportId)}`),
      apiRequest<{ weather: WeatherItem }>(`/api/weather/${encodeURIComponent(weatherAirportId)}`),
    ])
      .then(([sum, w]) => {
        if (!active) return;
        setSummary(sum);
        setWeather(w.weather);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load dashboard summary.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedAirportId, refreshTick, airports]);

  if (loading && !summary) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-[#151F30] animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 h-72 rounded-xl bg-[#151F30] animate-pulse" />
          <div className="lg:col-span-5 h-72 rounded-xl bg-[#151F30] animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl bg-[#151F30] border border-[#EF4444]/30 p-6 text-sm text-[#FCA5A5]">
        {error}
      </div>
    );
  }

  if (!summary) return null;

  const kpis = [
    { label: 'Total flights', value: summary.kpis.totalFlights, sub: 'Synthetic schedule' },
    { label: 'Active flights', value: summary.kpis.activeFlights, sub: 'Boarding, air, scheduled' },
    { label: 'Delayed flights', value: summary.kpis.delayedFlights, sub: 'Above delay threshold', accent: summary.kpis.delayedFlights > 0 ? 'text-[#F59E0B]' : undefined },
    { label: 'Cancelled flights', value: summary.kpis.cancelledFlights, sub: 'Requires rebooking', accent: summary.kpis.cancelledFlights > 0 ? 'text-[#EF4444]' : undefined },
    { label: 'Active disruptions', value: summary.kpis.activeDisruptions, sub: `${summary.severityCounts.CRITICAL ?? 0} critical · ${summary.severityCounts.HIGH ?? 0} high`, accent: summary.kpis.activeDisruptions > 0 ? 'text-[#EF4444]' : undefined },
    { label: 'Affected passengers', value: summary.kpis.affectedPassengers, sub: `${summary.kpis.atRiskBaggage} bags at risk` },
    { label: 'Available gates', value: `${summary.kpis.availableGates}/${summary.kpis.totalGates}`, sub: 'Compatible stands' },
    { label: 'Available crew', value: `${summary.kpis.availableCrew}/${summary.kpis.totalCrew}`, sub: 'Standby qualified' },
  ];

  const statusLabels = Object.keys(summary.statusCounts);
  const statusData = {
    labels: statusLabels.map((l) => l.replace(/_/g, ' ')),
    datasets: [
      {
        data: statusLabels.map((l) => summary.statusCounts[l]),
        backgroundColor: statusLabels.map((l) => {
          if (l === 'DELAYED') return '#F59E0B';
          if (l === 'CANCELLED' || l === 'DIVERTED') return '#EF4444';
          if (l === 'IN_FLIGHT' || l === 'BOARDING') return '#06B6D4';
          if (l === 'LANDED') return '#22C55E';
          return '#2563EB';
        }),
        borderColor: '#151F30',
        borderWidth: 2,
      },
    ],
  };

  const delayBarData = {
    labels: summary.delayByFlight.map((f) => f.flightNumber),
    datasets: [
      {
        label: 'Delay (min)',
        data: summary.delayByFlight.map((f) => f.delayMinutes),
        backgroundColor: summary.delayByFlight.map((f) =>
          f.delayMinutes >= 120 ? '#EF4444' : f.delayMinutes >= 60 ? '#F59E0B' : '#06B6D4',
        ),
        borderRadius: 4,
      },
    ],
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#F8FAFC]">
            Airport command centre
          </h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            {selectedAirportId === 'ALL'
              ? `Unified operational view across ${airports.length} airports (${airports.filter((a) => a.country === 'India').length} India + ${airports.filter((a) => a.country !== 'India').length} intl hubs)`
              : `Focused digital twin view for ${airports.find((a) => a.id === selectedAirportId)?.name ?? ''}`}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('disruptions')}
            className="px-4 py-2 text-xs font-medium text-[#CBD5E1] bg-[#151F30] hover:bg-[#1E2B42] border border-slate-700/70 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Simulate disruption
          </button>
          <button
            type="button"
            onClick={() => onNavigate('agents')}
            className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Open AI Agent Centre
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Operational metrics">
        {kpis.map((item) => (
          <div
            key={item.label}
            className="rounded-xl bg-[#151F30] border border-slate-800/80 p-4 flex flex-col justify-between"
          >
            <div className="text-xs font-medium text-[#94A3B8]">{item.label}</div>
            <div
              className={`mt-2 text-2xl font-semibold font-mono tabular-nums tracking-tight ${
                item.accent ?? 'text-[#F8FAFC]'
              }`}
            >
              {item.value}
            </div>
            <div className="mt-1 text-xs text-[#64748B] truncate">{item.sub}</div>
          </div>
        ))}
      </section>

      {/* Charts + Live Weather */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-5 rounded-xl bg-[#151F30] border border-slate-800/80 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-[#F8FAFC]">Delay duration by flight</h3>
            <span className="text-xs text-[#64748B]">Minutes</span>
          </div>
          {summary.delayByFlight.length > 0 ? (
            <div className="flex-1 min-h-[220px]">
              <Bar
                data={delayBarData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { display: false } },
                  scales: {
                    x: { ticks: { color: '#94A3B8', font: { size: 11 } }, grid: { display: false } },
                    y: {
                      ticks: { color: '#94A3B8', font: { size: 11 } },
                      grid: { color: 'rgba(148,163,184,0.1)' },
                    },
                  },
                }}
              />
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-sm text-[#64748B]">
              No active flight delays in this view.
            </div>
          )}
        </div>

        <div className="lg:col-span-3 rounded-xl bg-[#151F30] border border-slate-800/80 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-[#F8FAFC]">Flight status split</h3>
          </div>
          <div className="flex-1 min-h-[220px] flex items-center justify-center">
            <Doughnut
              data={statusData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                cutout: '64%',
                plugins: {
                  legend: {
                    position: 'bottom',
                    labels: { color: '#94A3B8', boxWidth: 10, padding: 12, font: { size: 11 } },
                  },
                },
              }}
            />
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl bg-[#151F30] border border-slate-800/80 p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                Live weather · {weather?.airportCode ?? 'HYD'}
              </h3>
              <span className="text-xs text-[#64748B]">Open-Meteo</span>
            </div>
            {weather && weather.status === 'AVAILABLE' ? (
              <>
                <div className="mt-4 flex items-baseline gap-3">
                  <span className="text-3xl font-mono font-semibold tabular-nums text-[#F8FAFC]">
                    {weather.temperatureC !== null ? `${weather.temperatureC.toFixed(1)}°C` : '—'}
                  </span>
                  <span className="text-sm text-[#94A3B8]">{weather.conditionLabel}</span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-[#CBD5E1]">
                  <div className="flex items-center gap-2">
                    <Wind className="w-4 h-4 text-[#06B6D4]" />
                    <span className="font-mono tabular-nums">
                      {weather.windSpeedKmh !== null ? `${weather.windSpeedKmh.toFixed(0)} km/h` : '—'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CloudRain className="w-4 h-4 text-[#06B6D4]" />
                    <span className="font-mono tabular-nums">
                      {weather.precipitationMm !== null ? `${weather.precipitationMm.toFixed(1)} mm` : '—'}
                    </span>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-slate-800/80 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#94A3B8]">Operational risk</span>
                    <StatusText status={weather.operationalRisk} />
                  </div>
                  <p className="mt-2 text-[#64748B] leading-relaxed">{weather.riskNotes[0]}</p>
                </div>
              </>
            ) : (
              <p className="mt-4 text-xs text-[#94A3B8]">
                {weather?.errorMessage || 'Weather data currently unavailable from Open-Meteo.'}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('airports')}
            className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#06B6D4] hover:underline self-start"
          >
            View all {airports.length} airports <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Active Disruptions & Recovery Summary */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-xl bg-[#151F30] border border-slate-800/80 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#F8FAFC]">Active operational alerts</h3>
            <button
              type="button"
              onClick={() => onNavigate('disruptions')}
              className="text-xs text-[#06B6D4] hover:underline"
            >
              Manage all
            </button>
          </div>
          {summary.recentDisruptions.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#64748B]">
              No active disruptions detected for the selected scope.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#101827]/70 text-[#94A3B8] border-b border-slate-800/80">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Flight</th>
                    <th className="py-2.5 px-4 font-medium">Airport</th>
                    <th className="py-2.5 px-4 font-medium">Type</th>
                    <th className="py-2.5 px-4 font-medium">Severity</th>
                    <th className="py-2.5 px-4 font-medium">Source</th>
                    <th className="py-2.5 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {summary.recentDisruptions.map((d) => (
                    <tr key={d.id} className="hover:bg-[#1E2B42]/40 transition-colors">
                      <td className="py-3 px-4 font-mono font-medium text-[#F8FAFC] whitespace-nowrap">
                        {d.flightNumber}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#CBD5E1]">{d.airportCode}</td>
                      <td className="py-3 px-4 text-[#CBD5E1]">
                        {d.disruptionType.replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={d.severity} />
                      </td>
                      <td className="py-3 px-4 text-[#64748B]">
                        {d.simulationScenario ? 'Simulation' : 'Simulated twin'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onTriggerAgents(d.id)}
                          className="text-[#06B6D4] hover:underline font-medium whitespace-nowrap"
                        >
                          Run 6 agents
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-xl bg-[#151F30] border border-slate-800/80 p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#F8FAFC]">Recovery & AI summary</h3>
            <dl className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-slate-800/60">
                <dt className="text-[#94A3B8]">Pending human approval</dt>
                <dd className="font-mono tabular-nums text-[#F59E0B] font-medium">
                  {summary.recoverySummary.pendingApproval}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-800/60">
                <dt className="text-[#94A3B8]">Approved recovery plans</dt>
                <dd className="font-mono tabular-nums text-[#22C55E] font-medium">
                  {summary.recoverySummary.approved}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-800/60">
                <dt className="text-[#94A3B8]">Rejected plans</dt>
                <dd className="font-mono tabular-nums text-[#EF4444] font-medium">
                  {summary.recoverySummary.rejected}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#94A3B8]">Recent agent executions</dt>
                <dd className="font-mono tabular-nums text-[#F8FAFC] font-medium">
                  {summary.recentAgentRuns.length}
                </dd>
              </div>
            </dl>
            {summary.recentAgentRuns[0] && (
              <div className="mt-4 pt-4 border-t border-slate-800/80 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#94A3B8]">Latest run</span>
                  <StatusText status={summary.recentAgentRuns[0].status} />
                </div>
                <div className="mt-1 font-mono text-[#64748B] truncate">
                  {summary.recentAgentRuns[0].executionId} · {formatDateTime(summary.recentAgentRuns[0].startedAt)}
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('recovery')}
            className="mt-5 w-full py-2 px-4 rounded-lg bg-[#101827] hover:bg-[#1E2B42] border border-slate-700/70 text-xs font-medium text-[#F8FAFC] transition-colors"
          >
            Review recovery plans
          </button>
        </div>
      </section>
    </div>
  );
};
