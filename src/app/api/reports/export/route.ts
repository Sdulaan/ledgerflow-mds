import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { listBatches, listCollectors, listCustomers } from '@/lib/db';
import {
  computeMasterDashboardData,
  filterCollectionRecords,
  flattenBatches,
  formatDisplayDate,
} from '@/lib/domain';
import {
  buildSafeFilename,
  generateExcelReportBuffer,
  generatePdfReportBuffer,
  getReportLabel,
} from '@/lib/reports/export';
import type { PaymentType, ReportType } from '@/lib/types';

const VALID_REPORTS: ReportType[] = [
  'collector-monthly',
  'customer-wise',
  'date-range',
  'monthly-master',
  'cash-cheque',
  'individual-collector',
];

export async function POST(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      format?: 'xlsx' | 'pdf';
      reportType?: ReportType;
      collectorId?: string;
      customerId?: string;
      invoiceNumber?: string;
      paymentType?: 'All' | PaymentType;
      dateFrom?: string;
      dateTo?: string;
      month?: string;
      day?: string;
      year?: number;
    };

    const format = body.format === 'pdf' ? 'pdf' : 'xlsx';
    const reportType = VALID_REPORTS.includes(body.reportType as ReportType)
      ? (body.reportType as ReportType)
      : 'collector-monthly';

    const collectorId = body.collectorId || 'all';
    const customerId = body.customerId || 'all';
    const invoiceNumber = body.invoiceNumber || '';
    const paymentType = body.paymentType || 'All';
    const dateFrom = body.dateFrom || '';
    const dateTo = body.dateTo || '';
    const month = body.month || '';
    const day = body.day || '';
    const year = Number.isFinite(Number(body.year)) ? Number(body.year) : 2026;

    const [batches, collectors, customers] = await Promise.all([
      listBatches(),
      listCollectors(),
      listCustomers(),
    ]);

    const flat = flattenBatches(batches);

    let records = flat;
    const filterNotes: string[] = [];

    if (collectorId !== 'all') {
      const col = collectors.find((c) => c.id === collectorId);
      if (col) filterNotes.push(`Collector: ${col.name}`);
    }
    if (customerId !== 'all') {
      const cust = customers.find((c) => c.id === customerId);
      if (cust) filterNotes.push(`Customer: ${cust.name}`);
    }
    if (day) filterNotes.push(`Date: ${formatDisplayDate(day)}`);
    else if (month && month !== 'all') filterNotes.push(`Month: ${month}`);
    else if (dateFrom || dateTo) {
      filterNotes.push(
        `Range: ${dateFrom ? formatDisplayDate(dateFrom) : 'Start'} to ${
          dateTo ? formatDisplayDate(dateTo) : 'Present'
        }`
      );
    } else {
      filterNotes.push(`Year: ${year}`);
    }
    if (paymentType !== 'All') filterNotes.push(`Payment Type: ${paymentType}`);
    if (invoiceNumber.trim()) filterNotes.push(`Invoice Search: ${invoiceNumber.trim()}`);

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

    const dashboard = computeMasterDashboardData(
      batches,
      collectors,
      year,
      'all',
      collectorId
    );

    const payload = {
      reportType,
      title: getReportLabel(reportType),
      subtitle: `${filterNotes.join('  |  ')}  |  Generated ${formatDisplayDate(
        new Date().toISOString().slice(0, 10)
      )}`,
      records,
      monthlySummary: dashboard.monthWiseSummary,
    };

    const filename = buildSafeFilename(reportType, format);

    if (format === 'xlsx') {
      const buffer = await generateExcelReportBuffer(payload);
      return new NextResponse(Buffer.from(buffer), {
        status: 200,
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const pdfBuffer = generatePdfReportBuffer(payload);
    return new NextResponse(Buffer.from(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to export report.' },
      { status: 500 }
    );
  }
}
