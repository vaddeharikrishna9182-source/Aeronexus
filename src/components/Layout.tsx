import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  ClipboardCheck,
  Cpu,
  DoorOpen,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plane,
  RefreshCw,
  ScrollText,
  Settings,
  Users,
  UserCheck,
  X,
} from 'lucide-react';
import type { AirportItem, PageId, SafeUser } from '../types.ts';

interface LayoutProps {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  user: SafeUser;
  onLogout: () => void;
  airports: AirportItem[];
  selectedAirportId: string;
  onSelectAirport: (id: string) => void;
  onRefresh: () => void;
  lastRefreshedAt: string | null;
  activeDisruptionsCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'airports', label: 'Airport Overview', icon: Building2 },
  { id: 'flights', label: 'Live Flights', icon: Plane },
  { id: 'map', label: 'Flight Tracking', icon: Map },
  { id: 'disruptions', label: 'Disruptions', icon: AlertTriangle },
  { id: 'agents', label: 'AI Agent Centre', icon: Cpu },
  { id: 'recovery', label: 'Recovery Plans', icon: ClipboardCheck },
  { id: 'passengers', label: 'Passengers', icon: Users },
  { id: 'gates', label: 'Gate Management', icon: DoorOpen },
  { id: 'baggage', label: 'Baggage Tracking', icon: Briefcase },
  { id: 'crew', label: 'Crew Management', icon: UserCheck },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'reports', label: 'Analytics & Reports', icon: BarChart3 },
  { id: 'audit', label: 'Audit Logs', icon: ScrollText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({
  currentPage,
  onNavigate,
  user,
  onLogout,
  airports,
  selectedAirportId,
  onSelectAirport,
  onRefresh,
  lastRefreshedAt,
  activeDisruptionsCount,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === currentPage);
  const activeAirport = airports.find((a) => a.id === selectedAirportId);

  const handleNavClick = (id: PageId) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#080D18] text-[#F8FAFC]">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen bg-[#101827] border-r border-slate-800/80 flex flex-col transition-all duration-200 shrink-0 ${
          collapsed ? 'w-[72px]' : 'w-[248px]'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800/80">
          {!collapsed ? (
            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus:outline-none"
            >
              <svg
                width="26"
                height="26"
                viewBox="0 0 28 28"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect width="28" height="28" rx="6" fill="#151F30" />
                <path
                  d="M6 17.5L22 9.5L15.8 20L13.2 15.2L6 17.5Z"
                  stroke="#06B6D4"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <circle cx="13.2" cy="15.2" r="1.4" fill="#2563EB" />
              </svg>
              <span className="text-[17px] font-semibold tracking-tight text-[#F8FAFC]">
                AeroNexus
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              className="mx-auto"
              aria-label="AeroNexus Home"
            >
              <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <rect width="28" height="28" rx="6" fill="#151F30" />
                <path
                  d="M6 17.5L22 9.5L15.8 20L13.2 15.2L6 17.5Z"
                  stroke="#06B6D4"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 text-[#94A3B8] hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.id === currentPage;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#2563EB]/18 text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-slate-800/50'
                }`}
              >
                <Icon
                  className={`w-[17px] h-[17px] shrink-0 ${
                    active ? 'text-[#06B6D4]' : 'text-[#64748B]'
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
                {!collapsed && item.id === 'disruptions' && activeDisruptionsCount > 0 && (
                  <span className="ml-auto font-mono text-[11px] tabular-nums text-[#F59E0B]">
                    {activeDisruptionsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-3 space-y-2">
          {!collapsed && (
            <div className="px-2 py-1.5 text-xs text-[#94A3B8]">
              <div className="font-medium text-[#F8FAFC] truncate">{user.name}</div>
              <div className="truncate mt-0.5">{user.role.charAt(0) + user.role.slice(1).toLowerCase()}</div>
            </div>
          )}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onLogout}
              className="flex-1 flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-slate-800/60 rounded-lg transition-colors whitespace-nowrap"
              title="Sign out"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Sign out</span>}
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:flex p-2 text-[#64748B] hover:text-[#F8FAFC] hover:bg-slate-800/60 rounded-lg transition-colors"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar: Breadcrumb / Airport Selector / Primary Actions */}
        <header className="sticky top-0 z-30 h-16 px-4 lg:px-7 bg-[#080D18]/92 backdrop-blur-md border-b border-slate-800/80 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 text-[#94A3B8] hover:text-white rounded-lg"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#64748B] hidden sm:inline whitespace-nowrap">Operations</span>
              <span className="text-[#475569] hidden sm:inline" aria-hidden="true">/</span>
              <h1 className="font-semibold text-[#F8FAFC] truncate whitespace-nowrap">
                {currentNav?.label ?? 'Dashboard'}
              </h1>
              {activeAirport && (
                <>
                  <span className="text-[#475569] hidden md:inline" aria-hidden="true">·</span>
                  <span className="text-xs font-mono text-[#06B6D4] hidden md:inline whitespace-nowrap">
                    {activeAirport.code}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <label htmlFor="airport-selector" className="sr-only">
              Select airport
            </label>
            <select
              id="airport-selector"
              value={selectedAirportId}
              onChange={(e) => onSelectAirport(e.target.value)}
              className="h-9 px-3 rounded-lg bg-[#101827] border border-slate-700/70 text-xs font-medium text-[#F8FAFC] focus:outline-none focus:border-[#06B6D4]"
            >
              <option value="ALL">All Airports ({airports.length})</option>
              {airports.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.city}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onRefresh}
              className="h-9 px-3 inline-flex items-center gap-2 rounded-lg bg-[#151F30] hover:bg-[#1E2B42] border border-slate-700/70 text-xs font-medium text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
              title={lastRefreshedAt ? `Last synced ${new Date(lastRefreshedAt).toLocaleTimeString()}` : 'Refresh data'}
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#06B6D4]" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-7 max-w-[1480px] w-full mx-auto">
          {children}
        </main>

        <footer className="px-4 lg:px-7 py-3 border-t border-slate-800/60 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B] no-print">
          <div className="flex items-center gap-2">
            <Activity className="w-3.5 h-3.5 text-[#64748B]" />
            <span>
              Airport coordinates verified · Schedules, manifests, gates, baggage, and crew use clearly labeled synthetic demonstration data
            </span>
          </div>
          {lastRefreshedAt && (
            <span className="font-mono tabular-nums">
              Synced {new Date(lastRefreshedAt).toLocaleTimeString([], { hour12: false })}
            </span>
          )}
        </footer>
      </div>
    </div>
  );
};
