'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '@/lib/api-client';
import { formatAmount } from '@/lib/domain';
import type { Collector, MasterDashboardData } from '@/lib/types';

interface MasterDashboardViewProps {
  token: string;
  refreshSignal: number;
}

interface DashboardApiResponse {
  dashboard: MasterDashboardData;
  collectors: Collector[];
}

const MONTH_OPTIONS = [
  { value: 'all', label: 'All Months (Full Year)' },
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

export function MasterDashboardView({
  token,
  refreshSignal,
}: MasterDashboardViewProps) {
  const [year, setYear] = useState<number>(() => new Date().getFullYear());
  const [monthPart, setMonthPart] = useState<string>(() =>
    String(new Date().getMonth() + 1).padStart(2, '0')
  );
  const [selectedCollectorId, setSelectedCollectorId] = useState<string>('all');
  const [data, setData] = useState<MasterDashboardData | null>(null);
  const [collectors, setCollectors] = useState<Collector[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const selectedMonthParam = monthPart === 'all' ? 'all' : `${year}-${monthPart}`;

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        year: String(year),
        month: selectedMonthParam,
        collectorId: selectedCollectorId,
      });
      const res = await apiFetch<DashboardApiResponse>(
        `/api/dashboard?${qs.toString()}`,
        { token }
      );
      setData(res.dashboard);
      setCollectors(res.collectors);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load Master Dashboard.'
      );
    } finally {
      setLoading(false);
    }
  }, [token, year, selectedMonthParam, selectedCollectorId]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard, refreshSignal]);

  const activeCollectorName =
    selectedCollectorId === 'all'
      ? 'All Cash Collectors (Overall)'
      : collectors.find((c) => c.id === selectedCollectorId)?.name ||
        'Selected Collector';

  const activeMonthLabel =
    monthPart === 'all'
      ? `Full Year ${year}`
      : `${MONTH_OPTIONS.find((m) => m.value === monthPart)?.label || ''} ${year}`;

  const maxMonthlyTotal = Math.max(
    ...(data?.monthWiseSummary.map((m) => m.total) || [1]),
    1
  );

  const annualCash =
    data?.monthWiseSummary.reduce((acc, m) => acc + m.cash, 0) || 0;
  const annualCheque =
    data?.monthWiseSummary.reduce((acc, m) => acc + m.cheque, 0) || 0;
  const annualTotal =
    data?.monthWiseSummary.reduce((acc, m) => acc + m.total, 0) || 0;

  return (
    <div className="space-y-6">
      {/* Page Header & Period Filter */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Master Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Consolidated cash and cheque collection performance across all cash
            collectors.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label
              htmlFor="dashboard-year"
              className="block text-xs font-medium text-slate-500 mb-1"
            >
              Reporting Year
            </label>
            <select
              id="dashboard-year"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {Array.from(
                new Set([year, ...(data?.availableYears || [])])
              )
                .sort((a, b) => b - a)
                .map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="dashboard-month"
              className="block text-xs font-medium text-slate-500 mb-1"
            >
              Summary Period
            </label>
            <select
              id="dashboard-month"
              value={monthPart}
              onChange={(e) => setMonthPart(e.target.value)}
              className="h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {/* STRICT REQUIREMENT: Display ONLY these 3 summary figures on Master Dashboard */}
      <section aria-label="Collection Summary Figures">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <p className="text-xs font-medium text-slate-500">
              Total Monthly Collection
            </p>
            <p className="mt-2 font-mono tabular-nums text-3xl font-semibold tracking-tight text-slate-900">
              {loading && !data
                ? '—'
                : formatAmount(data?.totalMonthlyCollection ?? 0)}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              {activeMonthLabel} · Consolidated Cash &amp; Cheque
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <p className="text-xs font-medium text-slate-500">
              Total Cash Collection
            </p>
            <p className="mt-2 font-mono tabular-nums text-3xl font-semibold tracking-tight text-emerald-700">
              {loading && !data
                ? '—'
                : formatAmount(data?.totalCashCollection ?? 0)}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              {activeMonthLabel} · Direct Cash Receipts
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <p className="text-xs font-medium text-slate-500">
              Total Cheque Collection
            </p>
            <p className="mt-2 font-mono tabular-nums text-3xl font-semibold tracking-tight text-blue-700">
              {loading && !data
                ? '—'
                : formatAmount(data?.totalChequeCollection ?? 0)}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              {activeMonthLabel} · Cheque Instruments
            </p>
          </div>
        </div>
      </section>

      {/* Section 7.1: Cash Collector-wise Monthly Graph */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Cash Collector-wise Monthly Graph
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Showing monthly collection performance for{' '}
              <span className="font-medium text-slate-900">
                {activeCollectorName}
              </span>{' '}
              ({year})
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label
              htmlFor="dashboard-collector-filter"
              className="text-xs font-medium text-slate-600 whitespace-nowrap"
            >
              Cash Collector
            </label>
            <select
              id="dashboard-collector-filter"
              value={selectedCollectorId}
              onChange={(e) => setSelectedCollectorId(e.target.value)}
              className="h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 min-w-[220px]"
            >
              <option value="all">All Cash Collectors (Overall)</option>
              {collectors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-6 h-[320px] w-full">
          {data && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.collectorMonthlySeries}
                margin={{ top: 8, right: 16, left: 12, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#e2e8f0"
                />
                <XAxis
                  dataKey="monthLabel"
                  tick={{ fill: '#475569', fontSize: 12 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#475569', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) =>
                    v >= 1_000_000
                      ? `${(v / 1_000_000).toFixed(1)}M`
                      : v >= 1_000
                        ? `${Math.round(v / 1_000)}k`
                        : String(v)
                  }
                />
                <Tooltip
                  formatter={(value) => formatAmount(Number(value ?? 0))}
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#cbd5e1',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar
                  dataKey="cash"
                  name="Cash Collection"
                  stackId="a"
                  fill="#15803d"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="cheque"
                  name="Cheque Collection"
                  stackId="a"
                  fill="#1d4ed8"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Overall View: Collector Comparison Breakdown when "All Cash Collectors" selected */}
        {selectedCollectorId === 'all' &&
          data &&
          data.collectorComparison.length > 0 && (
            <div className="mt-6 pt-6 border-t border-slate-100">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Collector Performance Comparison ({activeMonthLabel})
                </h3>
                <span className="text-xs text-slate-500">
                  Cash vs Cheque breakdown by collector
                </span>
              </div>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.collectorComparison}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      horizontal={false}
                      stroke="#e2e8f0"
                    />
                    <XAxis
                      type="number"
                      tick={{ fill: '#475569', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) =>
                        v >= 1_000 ? `${Math.round(v / 1_000)}k` : String(v)
                      }
                    />
                    <YAxis
                      type="category"
                      dataKey="collectorName"
                      width={160}
                      tick={{ fill: '#0f172a', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value) => formatAmount(Number(value ?? 0))}
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#cbd5e1',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="cash"
                      name="Cash"
                      stackId="c"
                      fill="#15803d"
                      barSize={18}
                    />
                    <Bar
                      dataKey="cheque"
                      name="Cheque"
                      stackId="c"
                      fill="#1d4ed8"
                      barSize={18}
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
      </section>

      {/* Section 7.2: Month-wise Collection Summary */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Month-wise Collection Summary ({year})
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Compare monthly total, cash, and cheque collections side by side.
              Click any month to inspect its summary figures above.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-6">Month</th>
                <th className="py-3 px-4 text-right">Cash Collection</th>
                <th className="py-3 px-4 text-right">Cheque Collection</th>
                <th className="py-3 px-4 text-right">Total Collection</th>
                <th className="py-3 px-6 w-56">Relative Comparison</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {(data?.monthWiseSummary || []).map((row) => {
                const mm = row.monthKey.slice(5, 7);
                const isSelected = monthPart === mm;
                const widthPct =
                  row.total > 0
                    ? Math.max(4, Math.round((row.total / maxMonthlyTotal) * 100))
                    : 0;
                return (
                  <tr
                    key={row.monthKey}
                    className={`transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3 px-6">
                      <button
                        type="button"
                        onClick={() => setMonthPart(mm)}
                        className={`text-left font-medium hover:text-blue-700 transition-colors cursor-pointer ${
                          isSelected ? 'text-blue-800 font-semibold' : 'text-slate-900'
                        }`}
                      >
                        {row.monthFullName}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                      {formatAmount(row.cash)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-blue-700">
                      {formatAmount(row.cheque)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatAmount(row.total)}
                    </td>
                    <td className="py-3 px-6">
                      <div className="h-2.5 w-full bg-slate-100 rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-blue-700 transition-all duration-200"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-sm text-slate-900">
                <td className="py-3.5 px-6">Annual Total ({year})</td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-800">
                  {formatAmount(annualCash)}
                </td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums text-blue-800">
                  {formatAmount(annualCheque)}
                </td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                  {formatAmount(annualTotal)}
                </td>
                <td className="py-3.5 px-6 text-xs font-normal text-slate-500">
                  12-month consolidated total
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
