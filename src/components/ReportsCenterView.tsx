'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Search } from 'lucide-react';
import { apiFetch, downloadReportFile } from '@/lib/api-client';
import {
  formatAmount,
  formatDisplayDate,
  isOverdueCreditDays,
} from '@/lib/domain';
import type {
  Collector,
  CollectorPeriodMode,
  Customer,
  FlattenedCollectionRecord,
  MonthlyMetricPoint,
  PaymentType,
  ReportType,
} from '@/lib/types';

export interface ReportPreset {
  reportType: ReportType;
  customerId?: string;
  collectorId?: string;
  collectorPeriodMode?: CollectorPeriodMode;
}

interface ReportsCenterViewProps {
  token: string;
  collectors: Collector[];
  customers: Customer[];
  preset: ReportPreset | null;
  refreshSignal: number;
}

interface ReportsApiResponse {
  reportType: ReportType;
  records: FlattenedCollectionRecord[];
  summary: { total: number; cash: number; cheque: number };
  monthlySummary: MonthlyMetricPoint[];
}

const TODAY_ISO = (() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
})();
const CURRENT_YEAR = Number(TODAY_ISO.slice(0, 4));
const YEAR_OPTIONS = Array.from({ length: 5 }, (_, i) => CURRENT_YEAR - i);

const REPORT_TABS: Array<{ id: ReportType; label: string }> = [
  { id: 'collector-monthly', label: 'Collector Monthly' },
  { id: 'customer-wise', label: 'Customer-wise' },
  { id: 'date-range', label: 'Date-range' },
  { id: 'monthly-master', label: 'Monthly Master' },
  { id: 'cash-cheque', label: 'Cash & Cheque' },
  { id: 'individual-collector', label: 'Individual Collector' },
];

export function ReportsCenterView({
  token,
  collectors,
  customers,
  preset,
  refreshSignal,
}: ReportsCenterViewProps) {
  const [reportType, setReportType] = useState<ReportType>(
    preset?.reportType || 'customer-wise'
  );
  const [collectorId, setCollectorId] = useState<string>(
    preset?.collectorId || 'all'
  );
  const [customerId, setCustomerId] = useState<string>(
    preset?.customerId || 'all'
  );
  const [invoiceNumber, setInvoiceNumber] = useState<string>('');
  const [paymentType, setPaymentType] = useState<'All' | PaymentType>('All');
  const [dateFrom, setDateFrom] = useState<string>(`${CURRENT_YEAR}-01-01`);
  const [dateTo, setDateTo] = useState<string>(`${CURRENT_YEAR}-12-31`);
  const [month, setMonth] = useState<string>(TODAY_ISO.slice(0, 7));
  const [day, setDay] = useState<string>(TODAY_ISO);
  const [year, setYear] = useState<number>(CURRENT_YEAR);
  const [collectorPeriodMode, setCollectorPeriodMode] =
    useState<CollectorPeriodMode>(preset?.collectorPeriodMode || 'monthly');

  const [records, setRecords] = useState<FlattenedCollectionRecord[]>([]);
  const [summary, setSummary] = useState({ total: 0, cash: 0, cheque: 0 });
  const [monthlySummary, setMonthlySummary] = useState<MonthlyMetricPoint[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [exporting, setExporting] = useState<'xlsx' | 'pdf' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!preset) return;
    setReportType(preset.reportType);
    if (preset.customerId) setCustomerId(preset.customerId);
    if (preset.collectorId) setCollectorId(preset.collectorId);
    if (preset.collectorPeriodMode) {
      setCollectorPeriodMode(preset.collectorPeriodMode);
    }
  }, [preset]);

  const buildFilterPayload = useCallback(() => {
    const payload: Record<string, string | number> = {
      reportType,
      year,
    };

    if (reportType === 'collector-monthly') {
      payload.collectorId = collectorId;
      if (month) payload.month = month;
    } else if (reportType === 'customer-wise') {
      payload.customerId = customerId;
      if (dateFrom) payload.dateFrom = dateFrom;
      if (dateTo) payload.dateTo = dateTo;
      if (invoiceNumber.trim()) payload.invoiceNumber = invoiceNumber.trim();
    } else if (reportType === 'date-range') {
      payload.collectorId = collectorId;
      if (dateFrom) payload.dateFrom = dateFrom;
      if (dateTo) payload.dateTo = dateTo;
      if (invoiceNumber.trim()) payload.invoiceNumber = invoiceNumber.trim();
    } else if (reportType === 'monthly-master') {
      payload.year = year;
    } else if (reportType === 'cash-cheque') {
      payload.paymentType = paymentType;
      payload.collectorId = collectorId;
      if (dateFrom) payload.dateFrom = dateFrom;
      if (dateTo) payload.dateTo = dateTo;
    } else if (reportType === 'individual-collector') {
      const targetCol =
        collectorId === 'all' && collectors[0] ? collectors[0].id : collectorId;
      payload.collectorId = targetCol;
      if (collectorPeriodMode === 'daily' && day) {
        payload.day = day;
      } else if (collectorPeriodMode === 'monthly' && month) {
        payload.month = month;
      } else {
        if (dateFrom) payload.dateFrom = dateFrom;
        if (dateTo) payload.dateTo = dateTo;
      }
    }

    return payload;
  }, [
    reportType,
    year,
    collectorId,
    month,
    customerId,
    dateFrom,
    dateTo,
    invoiceNumber,
    paymentType,
    collectorPeriodMode,
    day,
    collectors,
  ]);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = buildFilterPayload();
      const qs = new URLSearchParams(
        Object.entries(payload).map(([k, v]) => [k, String(v)])
      );
      const res = await apiFetch<ReportsApiResponse>(
        `/api/reports?${qs.toString()}`,
        { token }
      );
      setRecords(res.records);
      setSummary(res.summary);
      setMonthlySummary(res.monthlySummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load report.');
    } finally {
      setLoading(false);
    }
  }, [buildFilterPayload, token]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport, refreshSignal]);

  async function handleExport(format: 'xlsx' | 'pdf') {
    setExporting(format);
    setError(null);
    try {
      const payload = { ...buildFilterPayload(), format };
      await downloadReportFile(
        token,
        payload,
        `ledgerflow-${reportType}.${format}`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Unable to export ${format}.`
      );
    } finally {
      setExporting(null);
    }
  }

  const selectedCustomerObj =
    customerId !== 'all' ? customers.find((c) => c.id === customerId) : null;

  return (
    <div className="space-y-6">
      {/* Header + Export Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Reports &amp; Downloads
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Generate customer-wise, collector-wise, date-range, cash/cheque, and
            monthly master reports with Excel (.xlsx) and PDF (.pdf) export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => handleExport('xlsx')}
            disabled={exporting !== null}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>
              {exporting === 'xlsx' ? 'Generating Excel...' : 'Download Excel (.xlsx)'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            disabled={exporting !== null}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>
              {exporting === 'pdf' ? 'Generating PDF...' : 'Download PDF (.pdf)'}
            </span>
          </button>
        </div>
      </div>

      {/* Report Selector Tabs (6 required report types) */}
      <div
        role="tablist"
        aria-label="Report types"
        className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
      >
        {REPORT_TABS.map((tab) => {
          const active = reportType === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setReportType(tab.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Context-aware Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {reportType === 'customer-wise' && (
            <div>
              <label
                htmlFor="rep-customer"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Customer
              </label>
              <select
                id="rep-customer"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">All Customers</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(reportType === 'collector-monthly' ||
            reportType === 'date-range' ||
            reportType === 'cash-cheque' ||
            reportType === 'individual-collector') && (
            <div>
              <label
                htmlFor="rep-collector"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Cash Collector
              </label>
              <select
                id="rep-collector"
                value={
                  reportType === 'individual-collector' &&
                  collectorId === 'all' &&
                  collectors[0]
                    ? collectors[0].id
                    : collectorId
                }
                onChange={(e) => setCollectorId(e.target.value)}
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {reportType !== 'individual-collector' && (
                  <option value="all">All Cash Collectors</option>
                )}
                {collectors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
          )}

          {reportType === 'individual-collector' && (
            <div>
              <label
                htmlFor="rep-period-mode"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Report Period Type
              </label>
              <select
                id="rep-period-mode"
                value={collectorPeriodMode}
                onChange={(e) =>
                  setCollectorPeriodMode(e.target.value as CollectorPeriodMode)
                }
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="daily">Daily Report</option>
                <option value="monthly">Monthly Report</option>
                <option value="date-range">Selected Date-range</option>
              </select>
            </div>
          )}

          {reportType === 'individual-collector' &&
            collectorPeriodMode === 'daily' && (
              <div>
                <label
                  htmlFor="rep-day"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Collection Date
                </label>
                <input
                  id="rep-day"
                  type="date"
                  value={day}
                  onChange={(e) => setDay(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

          {(reportType === 'collector-monthly' ||
            (reportType === 'individual-collector' &&
              collectorPeriodMode === 'monthly')) && (
            <div>
              <label
                htmlFor="rep-month"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Month
              </label>
              <input
                id="rep-month"
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          {reportType === 'monthly-master' && (
            <div>
              <label
                htmlFor="rep-year"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Reporting Year
              </label>
              <select
                id="rep-year"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {YEAR_OPTIONS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}

          {reportType === 'cash-cheque' && (
            <div>
              <label
                htmlFor="rep-payment-type"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Payment Type
              </label>
              <select
                id="rep-payment-type"
                value={paymentType}
                onChange={(e) =>
                  setPaymentType(e.target.value as 'All' | PaymentType)
                }
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="All">All (Cash &amp; Cheque)</option>
                <option value="Cash">Cash Only</option>
                <option value="Cheque">Cheque Only</option>
              </select>
            </div>
          )}

          {(reportType === 'customer-wise' ||
            reportType === 'date-range' ||
            reportType === 'cash-cheque' ||
            (reportType === 'individual-collector' &&
              collectorPeriodMode === 'date-range')) && (
            <>
              <div>
                <label
                  htmlFor="rep-date-from"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  From Date
                </label>
                <input
                  id="rep-date-from"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label
                  htmlFor="rep-date-to"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  To Date
                </label>
                <input
                  id="rep-date-to"
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </>
          )}

          {(reportType === 'customer-wise' || reportType === 'date-range') && (
            <div>
              <label
                htmlFor="rep-invoice-search"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Search Invoice Number
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="rep-invoice-search"
                  type="search"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="e.g. INV-2026-1101"
                  className="w-full h-9 pl-8 pr-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          )}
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

      {/* Report Totals Strip (including individual customer total amount) */}
      <div className="bg-white border border-slate-200 rounded-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="text-sm text-slate-600">
          {selectedCustomerObj && reportType === 'customer-wise' ? (
            <>
              Individual Customer Total for{' '}
              <span className="font-semibold text-slate-900">
                {selectedCustomerObj.name}
              </span>
            </>
          ) : (
            <span className="font-medium text-slate-900">
              Filtered Report Totals
            </span>
          )}
          <span className="mx-2 text-slate-300">·</span>
          <span className="font-mono tabular-nums text-xs text-slate-500">
            {reportType === 'monthly-master'
              ? `${year} Monthly Summary`
              : `${records.length} invoice records`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <span className="text-xs text-slate-500 mr-2">Cash</span>
            <span className="font-mono tabular-nums font-semibold text-emerald-700">
              {formatAmount(summary.cash)}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 mr-2">Cheque</span>
            <span className="font-mono tabular-nums font-semibold text-blue-700">
              {formatAmount(summary.cheque)}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 mr-2">Total Collection</span>
            <span className="font-mono tabular-nums text-base font-bold text-slate-900">
              {formatAmount(summary.total)}
            </span>
          </div>
        </div>
      </div>

      {/* Report Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {reportType === 'monthly-master' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-6">Month</th>
                  <th className="py-3 px-4 text-right">Cash Collection</th>
                  <th className="py-3 px-4 text-right">Cheque Collection</th>
                  <th className="py-3 px-6 text-right">Total Collection</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {monthlySummary.map((m) => (
                  <tr key={m.monthKey} className="hover:bg-slate-50">
                    <td className="py-3 px-6 font-medium text-slate-900">
                      {m.monthFullName}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                      {formatAmount(m.cash)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-blue-700">
                      {formatAmount(m.cheque)}
                    </td>
                    <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatAmount(m.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-3 text-center">#</th>
                  <th className="py-3 px-3">Col. Date</th>
                  <th className="py-3 px-3">Reference</th>
                  <th className="py-3 px-3">Collector</th>
                  <th className="py-3 px-3">Customer Name</th>
                  <th className="py-3 px-3">Invoice No.</th>
                  <th className="py-3 px-3">Invoice Date</th>
                  <th className="py-3 px-3">Payment Date</th>
                  <th className="py-3 px-3">Payment Type</th>
                  <th className="py-3 px-3">Cheque No.</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 px-3 text-right">Credit Days</th>
                  <th className="py-3 px-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {loading ? (
                  <tr>
                    <td
                      colSpan={13}
                      className="py-10 px-4 text-center text-slate-500"
                    >
                      Loading collection records...
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td
                      colSpan={13}
                      className="py-10 px-4 text-center text-slate-500"
                    >
                      No collection records match the selected filters.
                    </td>
                  </tr>
                ) : (
                  records.map((rec, idx) => {
                    const overdue = isOverdueCreditDays(rec.creditDays);
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 text-center font-mono tabular-nums text-xs text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          {formatDisplayDate(rec.collectionDate)}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                          {rec.referenceNumber}
                        </td>
                        <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">
                          {rec.collectorName}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">
                          {rec.customerName}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-800 whitespace-nowrap">
                          {rec.invoiceNumber}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          {formatDisplayDate(rec.invoiceDate)}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          {formatDisplayDate(rec.paymentDate)}
                        </td>
                        <td className="py-2.5 px-3 text-xs font-medium whitespace-nowrap">
                          <span
                            className={
                              rec.paymentType === 'Cash'
                                ? 'text-emerald-700'
                                : 'text-blue-700'
                            }
                          >
                            {rec.paymentType}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                          {rec.chequeNumber || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                          {formatAmount(rec.amount)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums text-xs whitespace-nowrap ${
                            overdue
                              ? 'bg-red-100 text-red-800 font-bold'
                              : 'text-slate-700'
                          }`}
                        >
                          {rec.creditDays !== null
                            ? overdue
                              ? `${rec.creditDays} days (>80d)`
                              : `${rec.creditDays} days`
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600 min-w-[140px]">
                          {rec.remarks || '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-slate-500 flex items-center gap-1.5">
        <Download className="w-3.5 h-3.5" />
        <span>
          Credit periods exceeding 80 days are bolded and highlighted in both
          the on-screen ledger and downloaded Excel/PDF files.
        </span>
      </p>
    </div>
  );
}
