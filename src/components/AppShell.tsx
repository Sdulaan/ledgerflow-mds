'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  ClipboardEdit,
  FileSpreadsheet,
  LogOut,
  Menu,
  Plus,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import type { AuthSession } from './AuthGate';
import { CollectorManagementView } from './CollectorManagementView';
import { CollectionEntryView } from './CollectionEntryView';
import { CustomerManagementView } from './CustomerManagementView';
import { MasterDashboardView } from './MasterDashboardView';
import { ReportsCenterView, type ReportPreset } from './ReportsCenterView';
import type {
  Collector,
  CollectorPeriodMode,
  Customer,
  UserRole,
} from '@/lib/types';

type ActiveSection =
  | 'dashboard'
  | 'entry'
  | 'reports'
  | 'customers'
  | 'collectors';

interface AppShellProps {
  session: AuthSession;
  onSessionChange: (next: AuthSession) => void;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{
  id: ActiveSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Master Dashboard', icon: BarChart3 },
  { id: 'entry', label: 'Collection Entry', icon: ClipboardEdit },
  { id: 'reports', label: 'Reports & Exports', icon: FileSpreadsheet },
  { id: 'customers', label: 'Customers', icon: Building2 },
  { id: 'collectors', label: 'Cash Collectors', icon: Users },
];

export function AppShell({
  session,
  onSessionChange,
  onSignOut,
}: AppShellProps) {
  const [activeSection, setActiveSection] = useState<ActiveSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [collectors, setCollectors] = useState<Collector[]>([]);
  const [refreshSignal, setRefreshSignal] = useState<number>(0);
  const [entryCollectorId, setEntryCollectorId] = useState<string | null>(null);
  const [reportPreset, setReportPreset] = useState<ReportPreset | null>(null);
  const [switchingRole, setSwitchingRole] = useState(false);

  const loadMasterLists = useCallback(async () => {
    try {
      const [custRes, colRes] = await Promise.all([
        apiFetch<{ customers: Customer[] }>('/api/customers', {
          token: session.token,
        }),
        apiFetch<{ collectors: Collector[] }>('/api/collectors', {
          token: session.token,
        }),
      ]);
      setCustomers(custRes.customers);
      setCollectors(colRes.collectors);
    } catch {
      // handled per view
    }
  }, [session.token]);

  useEffect(() => {
    loadMasterLists();
  }, [loadMasterLists, refreshSignal]);

  function handleDataChanged() {
    setRefreshSignal((n) => n + 1);
  }

  async function handleRoleSwitch(value: string) {
    if (!session.user.canSwitchRole) return;
    setSwitchingRole(true);
    try {
      let role: UserRole = 'admin';
      let collectorId: string | null = null;
      if (value === 'viewer') {
        role = 'viewer';
      } else if (value.startsWith('collector:')) {
        role = 'collector';
        collectorId = value.slice('collector:'.length);
      }
      const next = await apiFetch<AuthSession>('/api/auth/session', {
        method: 'POST',
        token: session.token,
        body: { role, collectorId },
      });
      onSessionChange(next);
    } catch {
      // ignore invalid switch
    } finally {
      setSwitchingRole(false);
    }
  }

  const currentRoleValue =
    session.user.role === 'collector' && session.user.collectorId
      ? `collector:${session.user.collectorId}`
      : session.user.role;

  const activeLabel =
    NAV_ITEMS.find((i) => i.id === activeSection)?.label || 'Master Dashboard';

  function navigateTo(section: ActiveSection) {
    setActiveSection(section);
    setMobileMenuOpen(false);
  }

  function handleOpenCustomerReport(customerId: string) {
    setReportPreset({ reportType: 'customer-wise', customerId });
    setActiveSection('reports');
  }

  function handleOpenCollectorReport(
    collectorId: string,
    mode: CollectorPeriodMode
  ) {
    setReportPreset({
      reportType: 'individual-collector',
      collectorId,
      collectorPeriodMode: mode,
    });
    setActiveSection('reports');
  }

  function handleOpenCollectorEntry(collectorId: string) {
    setEntryCollectorId(collectorId);
    setActiveSection('entry');
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-slate-900 text-slate-200 border-r border-slate-800">
        <div className="h-16 px-6 flex items-center border-b border-slate-800">
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            LedgerFlow
          </span>
        </div>

        <nav
          aria-label="Main navigation"
          className="flex-1 px-3 py-5 space-y-1 overflow-y-auto"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Access Permission / Account Footer */}
        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-white truncate">
              {session.user.name}
            </p>
            <p className="text-slate-400 truncate capitalize">
              Role: {session.user.role}
            </p>
          </div>

          {session.user.canSwitchRole && (
            <div>
              <label
                htmlFor="sidebar-role-switch"
                className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 mb-1"
              >
                <Shield className="w-3 h-3" />
                <span>Access Permission View</span>
              </label>
              <select
                id="sidebar-role-switch"
                disabled={switchingRole}
                value={currentRoleValue}
                onChange={(e) => handleRoleSwitch(e.target.value)}
                className="w-full h-8 px-2 text-xs bg-slate-800 border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="admin">Administrator (Full Access)</option>
                <option value="viewer">Audit Viewer (Read-Only)</option>
                {collectors.map((c) => (
                  <option key={c.id} value={`collector:${c.id}`}>
                    Collector: {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] bg-slate-900 text-slate-100 flex flex-col h-full z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
              <span className="font-display text-lg font-bold text-white">
                LedgerFlow
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800">
              <button
                type="button"
                onClick={onSignOut}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 rounded-md cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Bar: Breadcrumb on left + 1 Primary Action on right */}
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-sm truncate"
            >
              <span className="font-display font-bold text-slate-900 lg:hidden">
                LedgerFlow
              </span>
              <span className="text-slate-400 lg:hidden">/</span>
              <span className="text-slate-500 hidden lg:inline">
                Collection System
              </span>
              <span className="text-slate-300 hidden lg:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {activeLabel}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeSection !== 'entry' && session.user.role !== 'viewer' && (
              <button
                type="button"
                onClick={() => navigateTo('entry')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>New Collection</span>
              </button>
            )}
          </div>
        </header>

        {/* Active View Canvas */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeSection === 'dashboard' && (
            <MasterDashboardView
              token={session.token}
              refreshSignal={refreshSignal}
            />
          )}

          {activeSection === 'entry' && (
            <CollectionEntryView
              token={session.token}
              user={session.user}
              customers={customers}
              collectors={collectors}
              initialCollectorId={entryCollectorId}
              onDataChanged={handleDataChanged}
            />
          )}

          {activeSection === 'reports' && (
            <ReportsCenterView
              token={session.token}
              collectors={collectors}
              customers={customers}
              preset={reportPreset}
              refreshSignal={refreshSignal}
            />
          )}

          {activeSection === 'customers' && (
            <CustomerManagementView
              token={session.token}
              user={session.user}
              customers={customers}
              onRefresh={handleDataChanged}
              onOpenCustomerReport={handleOpenCustomerReport}
            />
          )}

          {activeSection === 'collectors' && (
            <CollectorManagementView
              token={session.token}
              user={session.user}
              collectors={collectors}
              onRefresh={handleDataChanged}
              onOpenCollectorEntry={handleOpenCollectorEntry}
              onOpenCollectorReport={handleOpenCollectorReport}
            />
          )}
        </main>
      </div>
    </div>
  );
}
