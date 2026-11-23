import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { listBatches, listCollectors, listCustomers } from '@/lib/db';
import {
  computeMasterDashboardData,
  filterCollectionRecords,
  flattenBatches,
  summarizeAmounts,
} from '@/lib/domain';
import type { PaymentType, ReportType } from '@/lib/types';

export async function GET(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const reportType = (searchParams.get('reportType') ||
    'collector-monthly') as ReportType;
  const collectorId = searchParams.get('collectorId') || 'all';
  const customerId = searchParams.get('customerId') || 'all';
  const invoiceNumber = searchParams.get('invoiceNumber') || '';
  const paymentType = (searchParams.get('paymentType') || 'All') as
    | 'All'
    | PaymentType;
  const dateFrom = searchParams.get('dateFrom') || '';
  const dateTo = searchParams.get('dateTo') || '';
  const month = searchParams.get('month') || '';
  const day = searchParams.get('day') || '';
  const yearParam = Number(searchParams.get('year') || '2026');
  const year = Number.isFinite(yearParam) && yearParam >= 2000 ? yearParam : 2026;

  const [batches, collectors, customers] = await Promise.all([
    listBatches(),
    listCollectors(),
    listCustomers(),
  ]);

  const flat = flattenBatches(batches);

  let records = flat;
  switch (reportType) {
    case 'collector-monthly':
      records = filterCollectionRecords(flat, {
        collectorId,
        month: month || undefined,
        year: month ? undefined : year,
      });
      break;
    case 'customer-wise':
      records = filterCollectionRecords(flat, {
        customerId,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        invoiceNumber: invoiceNumber || undefined,
      });
      break;
    case 'date-range':
      records = filterCollectionRecords(flat, {
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        collectorId,
        invoiceNumber: invoiceNumber || undefined,
      });
      break;
    case 'monthly-master':
      records = filterCollectionRecords(flat, {
        year,
        month: month && month !== 'all' ? month : undefined,
      });
      break;
    case 'cash-cheque':
      records = filterCollectionRecords(flat, {
        paymentType,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        collectorId,
      });
      break;
    case 'individual-collector':
      records = filterCollectionRecords(flat, {
        collectorId,
        day: day || undefined,
        month: !day && month ? month : undefined,
        dateFrom: !day && !month ? dateFrom || undefined : undefined,
        dateTo: !day && !month ? dateTo || undefined : undefined,
      });
      break;
  }

  const summary = summarizeAmounts(records);
  const dashboard = computeMasterDashboardData(
    batches,
    collectors,
    year,
    'all',
    collectorId
  );

  return NextResponse.json({
    reportType,
    records,
    summary,
    monthlySummary: dashboard.monthWiseSummary,
    collectors,
    customers,
  });
}
