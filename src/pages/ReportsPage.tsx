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
import { Download, Printer } from 'lucide-react';
import { apiRequest, downloadCsv } from '../api.ts';

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

interface AnalyticsResponse {
  generatedAt: string;
  airportPerformance: Array<{
    code: string;
    totalFlights: number;
    delayedFlights: number;
    onTimeFlights: number;
    avgDelayMinutes: number;
  }>;
  disruptionByType: Record<string, number>;
  gateUtilization: { occupied: number; available: number; maintenance: number; unavailable: number };
  recoveryOutcomes: { pending: number; approved: number; rejected: number; incomplete: number };
  agentAvgDurationMs: Array<{ agent: string; avgMs: number; runs: number }>;
  delayDistribution: Array<{ flightNumber: string; airportId: string; delayMinutes: number; status: string }>;
  totalAgentRuns: number;
}

export const ReportsPage: React.FC<{ selectedAirportId: string; refreshTick: number }> = ({
  selectedAirportId,
  refreshTick,
}) => {
  const [data, setData] = useState<AnalyticsResponse | null>(null);

  useEffect(() => {
    apiRequest<AnalyticsResponse>(
      `/api/reports/analytics?airportId=${encodeURIComponent(selectedAirportId)}`,
    )
      .then(setData)
      .catch(() => {});
  }, [selectedAirportId, refreshTick]);

  if (!data) {
    return <div className="h-64 rounded-xl bg-[#151F30] animate-pulse" />;
  }

  const handleExportCsv = () => {
    downloadCsv(
      'aeronexus-flight-delay-report.csv',
      ['Flight Number', 'Airport ID', 'Status', 'Delay Minutes'],
      data.delayDistribution.map((f) => [f.flightNumber, f.airportId, f.status, f.delayMinutes]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 no-print">
        <div>
          <h2 className="text-2xl font-semibold text-[#F8FAFC]">Analytics & reports</h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Measured metrics calculated strictly from active AeroNexus operational records
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#CBD5E1] bg-[#151F30] hover:bg-[#1E2B42] border border-slate-700/80 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
          >
            <Printer className="w-3.5 h-3.5" /> Print PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 print-surface">
        <div className="rounded-xl bg-[#151F30] border border-slate-800/80 p-5">
          <h3 className="text-sm font-semibold text-[#F8FAFC] mb-4">Airport performance (on-time vs delayed)</h3>
          <div className="h-64">
            <Bar
              data={{
                labels: data.airportPerformance.map((a) => a.code),
                datasets: [
                  { label: 'On time', data: data.airportPerformance.map((a) => a.onTimeFlights), backgroundColor: '#22C55E', borderRadius: 4 },
                  { label: 'Delayed', data: data.airportPerformance.map((a) => a.delayedFlights), backgroundColor: '#F59E0B', borderRadius: 4 },
                ],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: '#94A3B8' } } },
                scales: {
                  x: { ticks: { color: '#94A3B8' }, grid: { display: false } },
                  y: { ticks: { color: '#94A3B8', precision: 0 }, grid: { color: 'rgba(148,163,184,0.1)' } },
                },
              }}
            />
          </div>
        </div>

        <div className="rounded-xl bg-[#151F30] border border-slate-800/80 p-5">
          <h3 className="text-sm font-semibold text-[#F8FAFC] mb-4">Gate utilization</h3>
          <div className="h-64">
            <Doughnut
              data={{
                labels: ['Occupied', 'Available', 'Maintenance', 'Unavailable'],
                datasets: [
                  {
                    data: [
                      data.gateUtilization.occupied,
                      data.gateUtilization.available,
                      data.gateUtilization.maintenance,
                      data.gateUtilization.unavailable,
                    ],
                    backgroundColor: ['#2563EB', '#22C55E', '#F59E0B', '#EF4444'],
                    borderColor: '#151F30',
                    borderWidth: 2,
                  },
                ],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                cutout: '62%',
                plugins: { legend: { position: 'bottom', labels: { color: '#94A3B8' } } },
              }}
            />
          </div>
        </div>

        <div className="rounded-xl bg-[#151F30] border border-slate-800/80 p-5">
          <h3 className="text-sm font-semibold text-[#F8FAFC] mb-4">Disruption distribution by type</h3>
          {Object.keys(data.disruptionByType).length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-[#64748B]">
              No disruptions recorded.
            </div>
          ) : (
            <div className="h-56">
              <Bar
                data={{
                  labels: Object.keys(data.disruptionByType).map((k) => k.replace(/_/g, ' ')),
                  datasets: [
                    {
                      label: 'Count',
                      data: Object.values(data.disruptionByType),
                      backgroundColor: '#06B6D4',
                      borderRadius: 4,
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { display: false } },
                  scales: {
                    x: { ticks: { color: '#94A3B8', font: { size: 10 } }, grid: { display: false } },
                    y: { ticks: { color: '#94A3B8', precision: 0 }, grid: { color: 'rgba(148,163,184,0.1)' } },
                  },
                }}
              />
            </div>
          )}
        </div>

        <div className="rounded-xl bg-[#151F30] border border-slate-800/80 p-5">
          <h3 className="text-sm font-semibold text-[#F8FAFC] mb-4">
            AI agent average duration ({data.totalAgentRuns} runs)
          </h3>
          {data.agentAvgDurationMs.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-[#64748B]">
              Run the six-agent pipeline to measure actual execution durations.
            </div>
          ) : (
            <div className="h-56">
              <Bar
                data={{
                  labels: data.agentAvgDurationMs.map((a) => a.agent.replace(/_AGENT$/, '').replace(/_/g, ' ')),
                  datasets: [
                    {
                      label: 'Avg duration (ms)',
                      data: data.agentAvgDurationMs.map((a) => a.avgMs),
                      backgroundColor: '#2563EB',
                      borderRadius: 4,
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { display: false } },
                  scales: {
                    x: { ticks: { color: '#94A3B8', font: { size: 10 } }, grid: { display: false } },
                    y: { ticks: { color: '#94A3B8' }, grid: { color: 'rgba(148,163,184,0.1)' } },
                  },
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
