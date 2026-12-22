import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api.ts';
import type { SafeUser, SettingsItem, UserRole } from '../types.ts';
import { StatusText } from '../components/StatusText.tsx';

export const SettingsPage: React.FC<{ user: SafeUser }> = ({ user }) => {
  const [settings, setSettings] = useState<SettingsItem | null>(null);
  const [integrations, setIntegrations] = useState<{
    geminiConfigured: boolean;
    twilioConfigured: boolean;
    openSkyAuthConfigured: boolean;
    openMeteoStatus: string;
  } | null>(null);
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'OPERATOR' as UserRole });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = user.role === 'ADMIN';

  useEffect(() => {
    apiRequest<{ settings: SettingsItem; integrations: typeof integrations }>('/api/settings')
      .then((res) => {
        setSettings(res.settings);
        setIntegrations(res.integrations);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load settings.'));
    if (isAdmin) {
      apiRequest<{ users: SafeUser[] }>('/api/auth/users')
        .then((r) => setUsers(r.users))
        .catch(() => {});
    }
  }, [isAdmin]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await apiRequest<{ settings: SettingsItem }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSettings(res.settings);
      setFeedback('Operational thresholds and configuration saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ user: SafeUser }>('/api/auth/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      setUsers((prev) => [...prev, res.user]);
      setNewUser({ name: '', email: '', password: '', role: 'OPERATOR' });
      setFeedback(`Created user ${res.user.email} (${res.user.role}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create user.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-[#F8FAFC]">Settings</h2>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Profile, integration readiness (no secret keys displayed), thresholds, and user access
        </p>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-[#22C55E]/10 border border-[#22C55E]/30 text-xs text-[#86EFAC]">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 rounded-xl bg-[#151F30] border border-slate-800/80 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#F8FAFC]">Signed-in profile</h3>
          <dl className="text-xs space-y-2.5">
            <div className="flex justify-between"><dt className="text-[#64748B]">Name</dt><dd className="text-[#F8FAFC]">{user.name}</dd></div>
            <div className="flex justify-between"><dt className="text-[#64748B]">Email</dt><dd className="font-mono text-[#CBD5E1]">{user.email}</dd></div>
            <div className="flex justify-between"><dt className="text-[#64748B]">Role</dt><dd className="font-mono text-[#06B6D4]">{user.role}</dd></div>
          </dl>

          <div className="pt-4 border-t border-slate-800/80 space-y-2.5 text-xs">
            <h4 className="font-semibold text-[#CBD5E1]">External service readiness</h4>
            <div className="flex justify-between">
              <span className="text-[#94A3B8]">Gemini AI API</span>
              <StatusText status={integrations?.geminiConfigured ? 'AVAILABLE' : 'NOT_CONFIGURED'} label={integrations?.geminiConfigured ? 'Configured' : 'Not set'} />
            </div>
            <div className="flex justify-between">
              <span className="text-[#94A3B8]">Open-Meteo Weather</span>
              <StatusText status="AVAILABLE" label="Public API active" />
            </div>
            <div className="flex justify-between">
              <span className="text-[#94A3B8]">OpenSky Auth</span>
              <StatusText status={integrations?.openSkyAuthConfigured ? 'AVAILABLE' : 'WARNING'} label={integrations?.openSkyAuthConfigured ? 'Authenticated' : 'Anonymous rate limit'} />
            </div>
            <div className="flex justify-between">
              <span className="text-[#94A3B8]">Twilio WhatsApp</span>
              <StatusText status={integrations?.twilioConfigured ? 'AVAILABLE' : 'NOT_CONFIGURED'} label={integrations?.twilioConfigured ? 'Configured' : 'Internal log only'} />
            </div>
            <div className="flex justify-between">
              <span className="text-[#94A3B8]">Google Maps Platform</span>
              <StatusText
                status={Boolean((import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim()) ? 'AVAILABLE' : 'NOT_CONFIGURED'}
                label={Boolean((import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim()) ? 'Configured' : 'Not set'}
              />
            </div>
          </div>
        </section>

        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-7 rounded-xl bg-[#151F30] border border-slate-800/80 p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-[#F8FAFC]">Operational thresholds & models</h3>
          {settings && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[#94A3B8] mb-1">Low delay (m)</label>
                <input disabled={!isAdmin} type="number" value={settings.delayThresholds.lowMin} onChange={(e) => setSettings({ ...settings, delayThresholds: { ...settings.delayThresholds, lowMin: Number(e.target.value) } })} className="w-full h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 font-mono text-white" />
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1">Medium delay (m)</label>
                <input disabled={!isAdmin} type="number" value={settings.delayThresholds.mediumMin} onChange={(e) => setSettings({ ...settings, delayThresholds: { ...settings.delayThresholds, mediumMin: Number(e.target.value) } })} className="w-full h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 font-mono text-white" />
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1">High delay (m)</label>
                <input disabled={!isAdmin} type="number" value={settings.delayThresholds.highMin} onChange={(e) => setSettings({ ...settings, delayThresholds: { ...settings.delayThresholds, highMin: Number(e.target.value) } })} className="w-full h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 font-mono text-white" />
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1">Critical delay (m)</label>
                <input disabled={!isAdmin} type="number" value={settings.delayThresholds.criticalMin} onChange={(e) => setSettings({ ...settings, delayThresholds: { ...settings.delayThresholds, criticalMin: Number(e.target.value) } })} className="w-full h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 font-mono text-white" />
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1">Max duty (h)*</label>
                <input disabled={!isAdmin} type="number" value={settings.crewSimulationLimits.maxDutyHours} onChange={(e) => setSettings({ ...settings, crewSimulationLimits: { ...settings.crewSimulationLimits, maxDutyHours: Number(e.target.value) } })} className="w-full h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 font-mono text-white" />
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1">Min rest (h)*</label>
                <input disabled={!isAdmin} type="number" value={settings.crewSimulationLimits.minRestHours} onChange={(e) => setSettings({ ...settings, crewSimulationLimits: { ...settings.crewSimulationLimits, minRestHours: Number(e.target.value) } })} className="w-full h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 font-mono text-white" />
              </div>
              <div className="col-span-2">
                <label className="block text-[#94A3B8] mb-1">Primary Gemini model</label>
                <input disabled={!isAdmin} type="text" value={settings.geminiModelPrimary} onChange={(e) => setSettings({ ...settings, geminiModelPrimary: e.target.value })} className="w-full h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 font-mono text-white" />
              </div>
            </div>
          )}
          <p className="text-[11px] text-[#64748B]">
            * Crew duty limits and delay severities are demonstration assumptions rather than statutory aviation regulations.
          </p>
          {isAdmin && (
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white disabled:opacity-50">
              {saving ? 'Saving…' : 'Save settings'}
            </button>
          )}
        </form>
      </div>

      {isAdmin && (
        <section className="rounded-xl bg-[#151F30] border border-slate-800/80 p-5 space-y-5">
          <h3 className="text-sm font-semibold text-[#F8FAFC]">User accounts & role management</h3>
          <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
            <input required placeholder="Full name" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} className="h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 text-white" />
            <input required type="email" placeholder="Email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} className="h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 text-white" />
            <input required minLength={8} type="password" placeholder="Password (8+ chars)" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 text-white" />
            <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })} className="h-9 px-3 rounded-lg bg-[#101827] border border-slate-700 text-white">
              <option value="OPERATOR">Airport Operator</option>
              <option value="VIEWER">Viewer</option>
              <option value="ADMIN">Admin</option>
            </select>
            <button type="submit" className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] font-medium text-white">Add user</button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#101827]/70 text-[#94A3B8] border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Name</th>
                  <th className="py-2.5 px-4 font-medium">Email</th>
                  <th className="py-2.5 px-4 font-medium">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-4 text-[#F8FAFC]">{u.name}</td>
                    <td className="py-2.5 px-4 font-mono text-[#CBD5E1]">{u.email}</td>
                    <td className="py-2.5 px-4 font-mono text-[#06B6D4]">{u.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
