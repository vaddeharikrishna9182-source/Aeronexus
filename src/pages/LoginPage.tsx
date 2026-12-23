import React, { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { apiRequest, setAuthToken } from '../api.ts';
import type { SafeUser } from '../types.ts';

const HERO_IMAGE = '/src/assets/images/aeronexus_login_hero_1797920132627.jpg';

interface LoginPageProps {
  sessionNotice?: string | null;
  onAuthenticated: (user: SafeUser) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ sessionNotice, onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register' | 'bootstrap'>('login');
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [checkingBootstrap, setCheckingBootstrap] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberHint, setRememberHint] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const checkStatus = () => {
      setCheckingBootstrap(true);
      setError(null);
      apiRequest<{ needsAdminSetup: boolean }>('/api/auth/bootstrap-status')
        .then((res) => {
          if (!active) return;
          setNeedsAdminSetup(res.needsAdminSetup);
          if (res.needsAdminSetup) {
            setMode('bootstrap');
          }
        })
        .catch((err) => {
          if (!active) return;
          setError(
            err instanceof Error
              ? err.message
              : 'Connecting to AeroNexus server failed. Please try again.',
          );
        })
        .finally(() => {
          if (active) setCheckingBootstrap(false);
        });
    };
    checkStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const endpoint =
        mode === 'bootstrap'
          ? '/api/auth/bootstrap-admin'
          : mode === 'register'
            ? '/api/auth/register'
            : '/api/auth/login';
      const body =
        mode === 'login' ? { email, password } : { name, email, password };
      const res = await apiRequest<{ token: string; user: SafeUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080D18] text-[#F8FAFC] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Hero Column */}
      <div className="relative hidden lg:flex lg:col-span-7 flex-col justify-between p-12 overflow-hidden bg-[#101827]">
        <img
          src={HERO_IMAGE}
          alt="International airport air traffic control tower and terminal apron at twilight"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#080D18] via-[#080D18]/65 to-[#080D18]/40" />

        <div className="relative z-10 flex items-center gap-3">
          <svg width="32" height="32" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <rect width="28" height="28" rx="6" fill="#080D18" fillOpacity="0.8" />
            <path
              d="M6 17.5L22 9.5L15.8 20L13.2 15.2L6 17.5Z"
              stroke="#06B6D4"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <circle cx="13.2" cy="15.2" r="1.4" fill="#2563EB" />
          </svg>
          <span className="text-xl font-semibold tracking-tight text-white">AeroNexus</span>
        </div>

        <div className="relative z-10 max-w-xl">
          <h1 className="text-4xl font-semibold tracking-tight leading-tight text-balance">
            Intelligent Airport Disruption Management and Recovery
          </h1>
          <p className="mt-4 text-base text-slate-300 leading-relaxed">
            Coordinate flight delays, passenger connections, gate assignments, baggage transfers,
            and crew availability across 46 Indian and international hub airports using Google Maps
            tracking and six specialized Gemini AI agents with human-in-the-loop approval.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300">
            <span>42 India Airports</span>
            <span aria-hidden="true">·</span>
            <span>4 Intl Hubs</span>
            <span aria-hidden="true">·</span>
            <span>Google Maps Tracking</span>
            <span aria-hidden="true">·</span>
            <span>Six-Agent Pipeline</span>
          </div>
        </div>
      </div>

      {/* Right Authentication Form Column */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-2.5 lg:hidden mb-8">
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
              <rect width="28" height="28" rx="6" fill="#151F30" />
              <path
                d="M6 17.5L22 9.5L15.8 20L13.2 15.2L6 17.5Z"
                stroke="#06B6D4"
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
            </svg>
            <span className="text-xl font-semibold tracking-tight">AeroNexus</span>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-[#F8FAFC]">
            {mode === 'bootstrap'
              ? 'Set up administrator account'
              : mode === 'register'
                ? 'Create viewer account'
                : 'Sign in to command centre'}
          </h2>
          <p className="mt-2 text-sm text-[#94A3B8]">
            {mode === 'bootstrap'
              ? 'First-run setup creates your initial administrator credentials securely on the server.'
              : mode === 'register'
                ? 'Self-registered accounts receive read-only Viewer permissions with masked passenger contacts.'
                : 'Access live weather, OpenSky telemetry, disruption simulations, and AI recovery plans.'}
          </p>

          {checkingBootstrap ? (
            <div className="mt-8 h-48 rounded-xl bg-[#101827] animate-pulse" />
          ) : (
            <form onSubmit={handleSubmit} className="mt-7 space-y-4">
              {mode !== 'login' && (
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Rao"
                    className="w-full h-11 px-3.5 rounded-lg bg-[#101827] border border-slate-700/80 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:outline-none focus:border-[#06B6D4]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@airport.example"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#101827] border border-slate-700/80 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:outline-none focus:border-[#06B6D4]"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'login' ? 1 : 8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'login' ? 'Enter password' : 'Minimum 8 characters'}
                    className="w-full h-11 px-3.5 pr-11 rounded-lg bg-[#101827] border border-slate-700/80 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:outline-none focus:border-[#06B6D4]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#CBD5E1]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'login' && (
                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 text-[#94A3B8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rememberHint}
                      onChange={(e) => setRememberHint(e.target.checked)}
                      className="rounded border-slate-700 bg-[#101827]"
                    />
                    Keep session active for 12h
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setInfo('Contact your system administrator to reset credentials.')
                    }
                    className="text-[#06B6D4] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {!error && sessionNotice && (
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                  {sessionNotice}
                </div>
              )}
              {error && (
                <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#FCA5A5]">
                  {error}
                </div>
              )}
              {info && (
                <div className="p-3 rounded-lg bg-[#06B6D4]/10 border border-[#06B6D4]/30 text-xs text-[#67E8F9]">
                  {info}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-sm font-medium text-white transition-colors disabled:opacity-50"
              >
                {submitting
                  ? 'Please wait…'
                  : mode === 'bootstrap'
                    ? 'Create administrator & enter'
                    : mode === 'register'
                      ? 'Create account'
                      : 'Sign in'}
              </button>
            </form>
          )}

          {!needsAdminSetup && (
            <div className="mt-6 pt-5 border-t border-slate-800/80 text-xs text-[#94A3B8] flex items-center justify-between">
              <span>
                {mode === 'login' ? 'Need read-only access?' : 'Already have an account?'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setInfo(null);
                  setMode(mode === 'login' ? 'register' : 'login');
                }}
                className="text-[#06B6D4] hover:underline font-medium"
              >
                {mode === 'login' ? 'Register viewer account' : 'Sign in instead'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
