'use client';

import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck, ArrowRight, Database } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api-client';
import type { SessionUser } from '@/lib/types';

export interface AuthSession {
  token: string;
  user: SessionUser & { canSwitchRole?: boolean };
}

interface AuthGateProps {
  onAuthenticated: (session: AuthSession) => void;
}

interface AuthStatusResponse {
  adminClaimed: boolean;
  envConfigured: boolean;
  databaseMode: 'neon-postgres' | 'mock-development';
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [name, setName] = useState('Finance Administrator');
  const [email, setEmail] = useState('admin@ledgerflow.local');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    apiFetch<AuthStatusResponse>('/api/auth/status')
      .then((res) => {
        if (mounted) {
          setStatus(res);
          setLoadingStatus(false);
        }
      })
      .catch(() => {
        if (mounted) {
          setError('Unable to reach authentication service.');
          setLoadingStatus(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  async function handleSetup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError('Please choose a password with at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const session = await apiFetch<AuthSession>('/api/auth/setup', {
        method: 'POST',
        body: { name, email, password },
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Setup failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!password) {
      setError('Please enter your administrator password.');
      return;
    }
    setSubmitting(true);
    try {
      const session = await apiFetch<AuthSession>('/api/auth/login', {
        method: 'POST',
        body: { password },
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  const isFirstRun = status ? !status.adminClaimed : false;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-6 py-12">
      <div className="mx-auto w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 border border-slate-200 bg-white rounded-xl overflow-hidden">
        {/* Left Context Column */}
        <div className="lg:col-span-5 bg-slate-900 text-slate-100 p-8 lg:p-10 flex flex-col justify-between">
          <div>
            <p className="font-display text-lg font-bold tracking-tight text-white">
              LedgerFlow
            </p>
            <h1 className="mt-6 font-display text-2xl font-bold tracking-tight text-white text-balance leading-snug">
              Cash Collector-wise Collection Report Management
            </h1>
            <p className="mt-4 text-sm text-slate-300 leading-relaxed">
              Centralized invoice collection ledger replacing manual spreadsheets
              with automatic credit-day calculation, Fill Handle data entry,
              role-based record editing, and instant Excel and PDF reports.
            </p>
          </div>

          <div className="mt-10 pt-6 border-t border-slate-800 space-y-3 text-xs text-slate-300">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>
                Signed <span className="font-mono text-slate-100">jose</span>{' '}
                session tokens with server-verified role permissions
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <Database className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>
                {status?.databaseMode === 'neon-postgres'
                  ? 'Connected to Neon Serverless Postgres'
                  : 'Mock Postgres repository active for initial development'}
              </span>
            </div>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="lg:col-span-7 p-8 lg:p-10 flex flex-col justify-center">
          {loadingStatus ? (
            <div className="space-y-4 py-8">
              <div className="h-6 w-48 bg-slate-200 rounded animate-pulse" />
              <div className="h-4 w-72 bg-slate-100 rounded animate-pulse" />
              <div className="h-10 w-full bg-slate-100 rounded animate-pulse mt-6" />
              <div className="h-10 w-full bg-slate-100 rounded animate-pulse" />
            </div>
          ) : isFirstRun ? (
            <form onSubmit={handleSetup} className="space-y-5" noValidate>
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Initialize Administrator Access
                </h2>
                <p className="mt-1.5 text-sm text-slate-600">
                  Set an administrator password for this workspace to mint a signed
                  session token and unlock the Master Dashboard.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
                >
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="setup-name"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Administrator Name
                  </label>
                  <input
                    id="setup-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="setup-email"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Work Email
                  </label>
                  <input
                    id="setup-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="setup-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Create Administrator Password
                </label>
                <input
                  id="setup-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  required
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-confirm"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Confirm Password
                </label>
                <input
                  id="setup-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  required
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <span>
                  {submitting
                    ? 'Creating Session...'
                    : 'Claim Admin & Open Dashboard'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-5" noValidate>
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Sign In to LedgerFlow
                </h2>
                <p className="mt-1.5 text-sm text-slate-600">
                  Enter your administrator password to issue a verified session
                  token.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
                >
                  {error}
                </div>
              )}

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Administrator Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    required
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
