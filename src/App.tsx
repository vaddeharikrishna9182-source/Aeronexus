import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest, setAuthToken, setUnauthorizedHandler } from './api.ts';
import type { AirportItem, PageId, SafeUser } from './types.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Layout } from './components/Layout.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { AirportsPage } from './pages/AirportsPage.tsx';
import { FlightsPage } from './pages/FlightsPage.tsx';
import { FlightMapPage } from './pages/FlightMapPage.tsx';
import { DisruptionsPage } from './pages/DisruptionsPage.tsx';
import { AgentCentrePage } from './pages/AgentCentrePage.tsx';
import { RecoveryPlansPage } from './pages/RecoveryPlansPage.tsx';
import { PassengersPage } from './pages/PassengersPage.tsx';
import { GatesPage } from './pages/GatesPage.tsx';
import { BaggagePage } from './pages/BaggagePage.tsx';
import { CrewPage } from './pages/CrewPage.tsx';
import { NotificationsPage } from './pages/NotificationsPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { AuditLogsPage } from './pages/AuditLogsPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';

export default function App() {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [currentPage, setCurrentPage] = useState<PageId>('dashboard');
  const [airports, setAirports] = useState<AirportItem[]>([]);
  const [selectedAirportId, setSelectedAirportId] = useState<string>('ALL');
  const [refreshTick, setRefreshTick] = useState(0);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null);
  const [activeDisruptionsCount, setActiveDisruptionsCount] = useState(0);
  const [pendingDisruptionId, setPendingDisruptionId] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthToken(null);
      setUser(null);
      setSessionNotice(
        'Your session expired or could not be verified. Please sign in again (on Vercel, set SESSION_SECRET in Environment Variables so sessions persist across instances).',
      );
    });
  }, []);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const quotaBanner = gmpQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  const loadAirportsAndAlerts = useCallback(async () => {
    if (!user) return;
    try {
      const [aptRes, disRes] = await Promise.all([
        apiRequest<{ airports: AirportItem[] }>('/api/airports'),
        apiRequest<{ disruptions: Array<{ status: string }> }>('/api/disruptions'),
      ]);
      setAirports(aptRes.airports);
      setActiveDisruptionsCount(
        disRes.disruptions.filter((d) => d.status !== 'RESET' && d.status !== 'RESOLVED').length,
      );
      setLastRefreshedAt(new Date().toISOString());
    } catch {
      // Handled by apiRequest unauthorized callback or page state
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    loadAirportsAndAlerts();
  }, [user, refreshTick, loadAirportsAndAlerts]);

  const handleRefresh = () => {
    setRefreshTick((t) => t + 1);
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    setAuthToken(null);
    setUser(null);
    setCurrentPage('dashboard');
  };

  const handleTriggerAgents = (disruptionId: string) => {
    setPendingDisruptionId(disruptionId);
    setCurrentPage('agents');
  };

  if (!user) {
    return (
      <ErrorBoundary>
        {quotaBanner}
        <LoginPage
          sessionNotice={sessionNotice}
          onAuthenticated={(u) => {
            setSessionNotice(null);
            setUser(u);
            setRefreshTick((t) => t + 1);
          }}
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      {quotaBanner}
      <Layout
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        user={user}
        onLogout={handleLogout}
        airports={airports}
        selectedAirportId={selectedAirportId}
        onSelectAirport={setSelectedAirportId}
        onRefresh={handleRefresh}
        lastRefreshedAt={lastRefreshedAt}
        activeDisruptionsCount={activeDisruptionsCount}
      >
        {currentPage === 'dashboard' && (
          <DashboardPage
            selectedAirportId={selectedAirportId}
            airports={airports}
            refreshTick={refreshTick}
            onNavigate={setCurrentPage}
            onTriggerAgents={handleTriggerAgents}
          />
        )}
        {currentPage === 'airports' && (
          <AirportsPage
            airports={airports}
            selectedAirportId={selectedAirportId}
            onSelectAirport={setSelectedAirportId}
            onAirportsChanged={handleRefresh}
            onNavigate={setCurrentPage}
            userRole={user.role}
            refreshTick={refreshTick}
          />
        )}
        {currentPage === 'flights' && (
          <FlightsPage selectedAirportId={selectedAirportId} refreshTick={refreshTick} />
        )}
        {currentPage === 'map' && (
          <FlightMapPage
            airports={airports}
            selectedAirportId={selectedAirportId}
            onSelectAirport={setSelectedAirportId}
          />
        )}
        {currentPage === 'disruptions' && (
          <DisruptionsPage
            selectedAirportId={selectedAirportId}
            userRole={user.role}
            refreshTick={refreshTick}
            onDataChanged={handleRefresh}
            onTriggerAgents={handleTriggerAgents}
          />
        )}
        {currentPage === 'agents' && (
          <AgentCentrePage
            selectedAirportId={selectedAirportId}
            userRole={user.role}
            pendingDisruptionId={pendingDisruptionId}
            onClearPendingDisruption={() => setPendingDisruptionId(null)}
            onNavigate={setCurrentPage}
          />
        )}
        {currentPage === 'recovery' && (
          <RecoveryPlansPage
            selectedAirportId={selectedAirportId}
            userRole={user.role}
            refreshTick={refreshTick}
          />
        )}
        {currentPage === 'passengers' && <PassengersPage refreshTick={refreshTick} />}
        {currentPage === 'gates' && (
          <GatesPage selectedAirportId={selectedAirportId} refreshTick={refreshTick} />
        )}
        {currentPage === 'baggage' && <BaggagePage refreshTick={refreshTick} />}
        {currentPage === 'crew' && (
          <CrewPage selectedAirportId={selectedAirportId} refreshTick={refreshTick} />
        )}
        {currentPage === 'notifications' && (
          <NotificationsPage userRole={user.role} refreshTick={refreshTick} />
        )}
        {currentPage === 'reports' && (
          <ReportsPage selectedAirportId={selectedAirportId} refreshTick={refreshTick} />
        )}
        {currentPage === 'audit' && <AuditLogsPage refreshTick={refreshTick} />}
        {currentPage === 'settings' && <SettingsPage user={user} />}
      </Layout>
    </ErrorBoundary>
  );
}
