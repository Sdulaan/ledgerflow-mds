import { currentMonthKey, isMonthKey, todayKey } from '@/lib/dates';
import { isDateKey, isUuid, isYear } from '@/lib/filters';
import type { ReportDefinition, ReportParams } from './types';

/** Reads report parameters from the URL, filling sensible defaults (this month, this year, today). */
export function parseReportParams(def: ReportDefinition, raw: URLSearchParams): ReportParams {
  const has = (k: ReportDefinition['params'][number]) => def.params.includes(k);
  const today = todayKey();
  const month = raw.get('month');
  const year = raw.get('year');
  const from = raw.get('from');
  const to = raw.get('to');
  const day = raw.get('day');
  const collector = raw.get('collector');
  const customer = raw.get('customer');
  const type = raw.get('type');
  const period = raw.get('period');
  const p: ReportParams = {};

  if (has('month')) p.month = isMonthKey(month) ? month : currentMonthKey();
  if (has('year')) p.year = isYear(year) ? Number(year) : Number(today.slice(0, 4));
  if (has('dateRange')) {
    p.from = isDateKey(from) ? from : `${today.slice(0, 8)}01`;
    p.to = isDateKey(to) ? to : today;
  }
  if (has('collector') && isUuid(collector)) p.collectorId = collector;
  if (has('customer') && isUuid(customer)) p.customerId = customer;
  if (has('invoice')) p.invoice = raw.get('invoice')?.trim().slice(0, 100) || undefined;
  if (has('paymentType') && (type === 'CASH' || type === 'CHEQUE')) p.paymentType = type;
  if (has('collectorPeriod')) {
    if (isUuid(collector)) p.collectorId = collector;
    p.period = period === 'day' || period === 'range' ? period : 'month';
    if (p.period === 'day') p.day = isDateKey(day) ? day : today;
    if (p.period === 'month') p.month = isMonthKey(month) ? month : currentMonthKey();
    if (p.period === 'range') {
      p.from = isDateKey(from) ? from : `${today.slice(0, 8)}01`;
      p.to = isDateKey(to) ? to : today;
    }
  }
  return p;
}

export function paramsToQuery(p: ReportParams): string {
  const q = new URLSearchParams();
  if (p.month) q.set('month', p.month);
  if (p.year) q.set('year', String(p.year));
  if (p.from) q.set('from', p.from);
  if (p.to) q.set('to', p.to);
  if (p.day) q.set('day', p.day);
  if (p.collectorId) q.set('collector', p.collectorId);
  if (p.customerId) q.set('customer', p.customerId);
  if (p.invoice) q.set('invoice', p.invoice);
  if (p.paymentType) q.set('type', p.paymentType);
  if (p.period) q.set('period', p.period);
  return q.toString();
}
