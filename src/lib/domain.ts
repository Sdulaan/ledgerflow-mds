import type {
  CollectionBatch,
  CollectionGridRow,
  CollectionItem,
  Collector,
  CollectorComparisonPoint,
  FillableColumn,
  FlattenedCollectionRecord,
  MasterDashboardData,
  MonthlyMetricPoint,
  PaymentType,
  SessionUser,
} from './types';

export const CREDIT_DAYS_HIGHLIGHT_THRESHOLD = 80;

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTH_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parse a YYYY-MM-DD calendar date into UTC epoch milliseconds (midnight).
 * Returns null if the format or calendar date is invalid.
 */
export function parseIsoDateUtc(isoDate: string): number | null {
  if (!isoDate || typeof isoDate !== 'string') return null;
  const match = ISO_DATE_RE.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return utc;
}

/**
 * Formula: Credit Days = Cheque Date or Cash Received Date - Invoice Date
 * Example: Invoice Date 01.11.2026 | Payment Date 20.11.2026 => 19 days.
 */
export function calculateCreditDays(
  invoiceDate: string,
  paymentDate: string
): number | null {
  const invUtc = parseIsoDateUtc(invoiceDate);
  const payUtc = parseIsoDateUtc(paymentDate);
  if (invUtc === null || payUtc === null) return null;
  return Math.round((payUtc - invUtc) / 86_400_000);
}

/**
 * Special Note: More than 80 days credit period should be bold & highlighted.
 */
export function isOverdueCreditDays(creditDays: number | null): boolean {
  return creditDays !== null && creditDays > CREDIT_DAYS_HIGHLIGHT_THRESHOLD;
}

/**
 * Display YYYY-MM-DD as DD.MM.YYYY (consistent with requirements document).
 */
export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '—';
  const match = ISO_DATE_RE.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

/**
 * Format numeric amounts with consistent 2 decimal places and thousands separators.
 */
export function formatAmount(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Increment a trailing numeric suffix while preserving zero-padding.
 * Example: INV-2026-0041 + step 1 => INV-2026-0042.
 */
export function incrementTrailingDigits(value: string, step: number): string {
  if (!value || step === 0) return value;
  const match = /^(.*?)(\d+)$/.exec(value);
  if (!match) return value;
  const prefix = match[1];
  const digits = match[2];
  const next = Math.max(0, Number(digits) + step);
  return `${prefix}${String(next).padStart(digits.length, '0')}`;
}

/**
 * Excel-like Fill Handle operation across target rows for columns 2..8.
 * Supports exact repeat ('copy') and sequential increment ('series' for invoice/cheque numbers).
 */
export function applyFillHandle(
  rows: CollectionGridRow[],
  sourceIndex: number,
  targetIndices: number[],
  column: FillableColumn,
  mode: 'copy' | 'series' = 'copy'
): CollectionGridRow[] {
  if (sourceIndex < 0 || sourceIndex >= rows.length || targetIndices.length === 0) {
    return rows;
  }
  const source = rows[sourceIndex];
  const targetSet = new Set(
    targetIndices.filter((idx) => idx >= 0 && idx < rows.length && idx !== sourceIndex)
  );
  if (targetSet.size === 0) return rows;

  return rows.map((row, idx) => {
    if (!targetSet.has(idx)) return row;
    const step = idx - sourceIndex;
    const updated: CollectionGridRow = { ...row };

    switch (column) {
      case 'customerName':
        updated.customerName = source.customerName;
        updated.customerId = source.customerId;
        break;
      case 'invoiceNumber':
        updated.invoiceNumber =
          mode === 'series'
            ? incrementTrailingDigits(source.invoiceNumber, step)
            : source.invoiceNumber;
        break;
      case 'invoiceDate':
        updated.invoiceDate = source.invoiceDate;
        updated.creditDays = calculateCreditDays(
          updated.invoiceDate,
          updated.paymentDate
        );
        break;
      case 'amount':
        updated.amount = source.amount;
        break;
      case 'paymentType':
        updated.paymentType = source.paymentType;
        if (source.paymentType === 'Cash') {
          updated.chequeNumber = '';
        }
        break;
      case 'chequeNumber':
        if (updated.paymentType === 'Cheque') {
          updated.chequeNumber =
            mode === 'series'
              ? incrementTrailingDigits(source.chequeNumber, step)
              : source.chequeNumber;
        }
        break;
      case 'paymentDate':
        updated.paymentDate = source.paymentDate;
        updated.creditDays = calculateCreditDays(
          updated.invoiceDate,
          updated.paymentDate
        );
        break;
    }

    return updated;
  });
}

export function flattenBatches(
  batches: CollectionBatch[]
): FlattenedCollectionRecord[] {
  const flat: FlattenedCollectionRecord[] = [];
  for (const batch of batches) {
    for (const item of batch.items) {
      flat.push({
        id: item.id,
        batchId: batch.id,
        lineNo: item.lineNo,
        collectionDate: batch.collectionDate,
        referenceNumber: batch.referenceNumber,
        collectorId: batch.collectorId,
        collectorName: batch.collectorName,
        customerId: item.customerId,
        customerName: item.customerName,
        invoiceNumber: item.invoiceNumber,
        invoiceDate: item.invoiceDate,
        amount: item.amount,
        paymentType: item.paymentType,
        chequeNumber: item.chequeNumber,
        paymentDate: item.paymentDate,
        creditDays:
          item.creditDays ??
          calculateCreditDays(item.invoiceDate, item.paymentDate),
        remarks: item.remarks,
      });
    }
  }
  return flat.sort((a, b) => {
    if (a.collectionDate !== b.collectionDate) {
      return b.collectionDate.localeCompare(a.collectionDate);
    }
    if (a.referenceNumber !== b.referenceNumber) {
      return a.referenceNumber.localeCompare(b.referenceNumber);
    }
    return a.lineNo - b.lineNo;
  });
}

export interface RecordFilterOptions {
  collectorId?: string;
  customerId?: string;
  customerName?: string;
  invoiceNumber?: string;
  paymentType?: 'All' | PaymentType;
  dateFrom?: string;
  dateTo?: string;
  month?: string; // YYYY-MM
  year?: number;
  day?: string; // YYYY-MM-DD
}

export function filterCollectionRecords(
  records: FlattenedCollectionRecord[],
  options: RecordFilterOptions
): FlattenedCollectionRecord[] {
  const invoiceNeedle = options.invoiceNumber?.trim().toLowerCase() || '';
  const customerNeedle = options.customerName?.trim().toLowerCase() || '';

  return records.filter((rec) => {
    if (
      options.collectorId &&
      options.collectorId !== 'all' &&
      rec.collectorId !== options.collectorId
    ) {
      return false;
    }
    if (
      options.customerId &&
      options.customerId !== 'all' &&
      rec.customerId !== options.customerId
    ) {
      return false;
    }
    if (
      customerNeedle &&
      !rec.customerName.toLowerCase().includes(customerNeedle)
    ) {
      return false;
    }
    if (
      invoiceNeedle &&
      !rec.invoiceNumber.toLowerCase().includes(invoiceNeedle)
    ) {
      return false;
    }
    if (
      options.paymentType &&
      options.paymentType !== 'All' &&
      rec.paymentType !== options.paymentType
    ) {
      return false;
    }
    if (options.day && rec.collectionDate !== options.day) {
      return false;
    }
    if (options.month && !rec.collectionDate.startsWith(options.month)) {
      return false;
    }
    if (options.year && !rec.collectionDate.startsWith(`${options.year}-`)) {
      return false;
    }
    if (options.dateFrom && rec.collectionDate < options.dateFrom) {
      return false;
    }
    if (options.dateTo && rec.collectionDate > options.dateTo) {
      return false;
    }
    return true;
  });
}

export function summarizeAmounts(records: FlattenedCollectionRecord[]): {
  total: number;
  cash: number;
  cheque: number;
} {
  let cash = 0;
  let cheque = 0;
  for (const r of records) {
    if (r.paymentType === 'Cash') {
      cash += r.amount;
    } else {
      cheque += r.amount;
    }
  }
  return {
    cash: roundMoney(cash),
    cheque: roundMoney(cheque),
    total: roundMoney(cash + cheque),
  };
}

function buildYearMonthlySeries(
  records: FlattenedCollectionRecord[],
  year: number
): MonthlyMetricPoint[] {
  const buckets: MonthlyMetricPoint[] = Array.from({ length: 12 }, (_, idx) => {
    const mm = String(idx + 1).padStart(2, '0');
    return {
      monthKey: `${year}-${mm}`,
      monthLabel: MONTH_SHORT[idx],
      monthFullName: `${MONTH_FULL[idx]} ${year}`,
      cash: 0,
      cheque: 0,
      total: 0,
    };
  });

  const prefix = `${year}-`;
  for (const r of records) {
    if (!r.collectionDate.startsWith(prefix)) continue;
    const monthIndex = Number(r.collectionDate.slice(5, 7)) - 1;
    if (monthIndex < 0 || monthIndex > 11) continue;
    const point = buckets[monthIndex];
    if (r.paymentType === 'Cash') {
      point.cash = roundMoney(point.cash + r.amount);
    } else {
      point.cheque = roundMoney(point.cheque + r.amount);
    }
    point.total = roundMoney(point.cash + point.cheque);
  }

  return buckets;
}

export function computeMasterDashboardData(
  batches: CollectionBatch[],
  collectors: Collector[],
  year: number,
  selectedMonth: string,
  selectedCollectorId: string
): MasterDashboardData {
  const allRecords = flattenBatches(batches);
  const yearSet = new Set<number>([year]);
  for (const r of allRecords) {
    const y = Number(r.collectionDate.slice(0, 4));
    if (Number.isFinite(y) && y > 2000) yearSet.add(y);
  }
  const availableYears = Array.from(yearSet).sort((a, b) => b - a);

  const kpiRecords =
    selectedMonth === 'all'
      ? filterCollectionRecords(allRecords, { year })
      : filterCollectionRecords(allRecords, { month: selectedMonth });

  const kpiTotals = summarizeAmounts(kpiRecords);
  const overallMonthlySeries = buildYearMonthlySeries(allRecords, year);

  const collectorRecords =
    selectedCollectorId && selectedCollectorId !== 'all'
      ? allRecords.filter((r) => r.collectorId === selectedCollectorId)
      : allRecords;

  const collectorMonthlySeries = buildYearMonthlySeries(collectorRecords, year);

  const comparisonSource =
    selectedMonth === 'all'
      ? filterCollectionRecords(allRecords, { year })
      : filterCollectionRecords(allRecords, { month: selectedMonth });

  const collectorMap = new Map<string, CollectorComparisonPoint>();
  for (const c of collectors) {
    collectorMap.set(c.id, {
      collectorId: c.id,
      collectorName: c.name,
      cash: 0,
      cheque: 0,
      total: 0,
    });
  }

  for (const r of comparisonSource) {
    const entry = collectorMap.get(r.collectorId) ?? {
      collectorId: r.collectorId,
      collectorName: r.collectorName,
      cash: 0,
      cheque: 0,
      total: 0,
    };
    if (r.paymentType === 'Cash') {
      entry.cash = roundMoney(entry.cash + r.amount);
    } else {
      entry.cheque = roundMoney(entry.cheque + r.amount);
    }
    entry.total = roundMoney(entry.cash + entry.cheque);
    collectorMap.set(r.collectorId, entry);
  }

  const collectorComparison = Array.from(collectorMap.values()).sort(
    (a, b) => b.total - a.total
  );

  return {
    year,
    selectedMonth,
    selectedCollectorId: selectedCollectorId || 'all',
    totalMonthlyCollection: kpiTotals.total,
    totalCashCollection: kpiTotals.cash,
    totalChequeCollection: kpiTotals.cheque,
    collectorMonthlySeries,
    overallMonthlySeries,
    collectorComparison,
    monthWiseSummary: overallMonthlySeries,
    availableYears,
  };
}

/**
 * Role-based permission checks for reopening/editing records & master data.
 */
export function canManageMasterData(user: SessionUser | null): boolean {
  return user?.role === 'admin';
}

export function canCreateBatchForCollector(
  user: SessionUser | null,
  collectorId: string
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'collector') {
    return user.collectorId === collectorId;
  }
  return false;
}

export function canEditBatch(
  user: SessionUser | null,
  batch: { collectorId: string }
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'collector') {
    return user.collectorId === batch.collectorId;
  }
  return false;
}

export interface BatchValidationInput {
  collectionDate: string;
  referenceNumber: string;
  collectorId: string;
  items: Array<{
    customerName: string;
    invoiceNumber: string;
    invoiceDate: string;
    amount: number;
    paymentType: PaymentType;
    chequeNumber: string;
    paymentDate: string;
    remarks?: string;
  }>;
}

export function validateBatchInput(input: BatchValidationInput): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (parseIsoDateUtc(input.collectionDate) === null) {
    errors.push('Collection Date must be a valid date (YYYY-MM-DD).');
  }
  if (!input.referenceNumber || !input.referenceNumber.trim()) {
    errors.push('Reference Number is required.');
  }
  if (!input.collectorId || !input.collectorId.trim()) {
    errors.push('Cash Collector Name must be selected.');
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    errors.push('At least one invoice collection row is required.');
  } else {
    input.items.forEach((item, index) => {
      const rowNum = index + 1;
      if (!item.customerName || !item.customerName.trim()) {
        errors.push(`Row ${rowNum}: Customer Name is required.`);
      }
      if (!item.invoiceNumber || !item.invoiceNumber.trim()) {
        errors.push(`Row ${rowNum}: Invoice Number is required.`);
      }
      if (parseIsoDateUtc(item.invoiceDate) === null) {
        errors.push(`Row ${rowNum}: Valid Invoice Date is required.`);
      }
      if (!Number.isFinite(item.amount) || item.amount <= 0) {
        errors.push(`Row ${rowNum}: Amount must be greater than 0.`);
      }
      if (item.paymentType !== 'Cash' && item.paymentType !== 'Cheque') {
        errors.push(`Row ${rowNum}: Payment Type must be Cash or Cheque.`);
      }
      if (
        item.paymentType === 'Cheque' &&
        (!item.chequeNumber || !item.chequeNumber.trim())
      ) {
        errors.push(`Row ${rowNum}: Cheque Number is required for Cheque payments.`);
      }
      if (parseIsoDateUtc(item.paymentDate) === null) {
        errors.push(`Row ${rowNum}: Valid Payment Date is required.`);
      }
    });
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Every collection row must point at a customer master record so that
 * customer-wise reports never miss invoices. Resolves a missing/stale
 * customerId by exact (case-insensitive) name match and reports rows that
 * match no existing customer.
 */
export function resolveCustomerLinks<
  T extends { customerId: string | null; customerName: string },
>(
  items: T[],
  customers: Array<{ id: string; name: string }>
): { items: T[]; errors: string[] } {
  const byId = new Map(customers.map((c) => [c.id, c]));
  const byName = new Map(customers.map((c) => [c.name.trim().toLowerCase(), c]));
  const errors: string[] = [];
  const resolved = items.map((item, idx) => {
    const match =
      (item.customerId ? byId.get(item.customerId) : undefined) ||
      byName.get(item.customerName.trim().toLowerCase());
    if (!match) {
      errors.push(
        `Row ${idx + 1}: "${item.customerName.trim()}" is not an existing customer. Select a customer from the suggestions or add the customer first.`
      );
      return item;
    }
    return { ...item, customerId: match.id, customerName: match.name };
  });
  return { items: resolved, errors };
}

export function normalizeCollectionItems(
  items: Array<
    Omit<CollectionItem, 'lineNo' | 'creditDays'> & {
      id?: string;
    }
  >
): CollectionItem[] {
  return items.map((item, idx) => {
    const paymentType: PaymentType =
      item.paymentType === 'Cheque' ? 'Cheque' : 'Cash';
    return {
      id: item.id || `item-${idx + 1}`,
      lineNo: idx + 1,
      customerId: item.customerId ?? null,
      customerName: item.customerName.trim(),
      invoiceNumber: item.invoiceNumber.trim(),
      invoiceDate: item.invoiceDate.trim(),
      amount: roundMoney(Number(item.amount)),
      paymentType,
      chequeNumber: paymentType === 'Cheque' ? item.chequeNumber.trim() : '',
      paymentDate: item.paymentDate.trim(),
      creditDays: calculateCreditDays(item.invoiceDate, item.paymentDate),
      remarks: (item.remarks || '').trim(),
    };
  });
}

/**
 * Sanitize cell values to guard against spreadsheet formula injection in Excel exports.
 */
export function sanitizeSpreadsheetText(value: string): string {
  if (!value) return '';
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}
