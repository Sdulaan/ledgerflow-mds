import 'server-only';
import { getMonthTotals, getRecords } from '@/lib/data/collections';
import { getCollector, getCustomer } from '@/lib/data/masters';
import { query } from '@/lib/db';
import { formatDate, monthEnd, monthLabel } from '@/lib/dates';
import { formatAmount } from '@/lib/format';
import { PAYMENT_LABEL, type CollectionRecord } from '@/types';
import type { Column, ReportData, ReportDefinition, ReportParams, Row, Section } from './types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const round = (n: number) => Math.round(n * 100) / 100;
const sum = (rows: CollectionRecord[]) => round(rows.reduce((s, r) => s + r.amount, 0));

function groupBy<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    const list = map.get(k);
    if (list) list.push(r);
    else map.set(k, [r]);
  }
  return map;
}

function summary(rows: CollectionRecord[]): ReportData['summary'] {
  const cash = sum(rows.filter((r) => r.payment_type === 'CASH'));
  const cheque = sum(rows.filter((r) => r.payment_type === 'CHEQUE'));
  return [
    { label: 'Total collection', value: formatAmount(cash + cheque) },
    { label: 'Cash', value: formatAmount(cash) },
    { label: 'Cheque', value: formatAmount(cheque) },
    { label: 'Invoices', value: rows.length.toLocaleString() },
  ];
}

const range = (from?: string, to?: string) => `${from ? formatDate(from) : 'Beginning'} – ${to ? formatDate(to) : 'Today'}`;

// Record columns, picked per report.
const COL: Record<string, Column> = {
  collection_date: { key: 'collection_date', label: 'Collection Date', type: 'date' },
  reference_number: { key: 'reference_number', label: 'Reference' },
  collector_name: { key: 'collector_name', label: 'Cash Collector' },
  customer_name: { key: 'customer_name', label: 'Customer Name' },
  invoice_number: { key: 'invoice_number', label: 'Invoice Number' },
  invoice_date: { key: 'invoice_date', label: 'Invoice Date', type: 'date' },
  amount: { key: 'amount', label: 'Amount', type: 'money' },
  payment_type: { key: 'payment_type', label: 'Payment Type' },
  cheque_number: { key: 'cheque_number', label: 'Cheque Number' },
  payment_date: { key: 'payment_date', label: 'Payment Date', type: 'date' },
  credit_days: { key: 'credit_days', label: 'Credit Days', type: 'days' },
  remarks: { key: 'remarks', label: 'Remarks' },
};
const cols = (...keys: (keyof typeof COL)[]) => keys.map((k) => COL[k]);

const toRow = (r: CollectionRecord): Row => ({
  cells: {
    collection_date: r.collection_date,
    reference_number: r.reference_number,
    collector_name: r.collector_name,
    customer_name: r.customer_name,
    invoice_number: r.invoice_number,
    invoice_date: r.invoice_date,
    amount: r.amount,
    payment_type: PAYMENT_LABEL[r.payment_type],
    cheque_number: r.cheque_number,
    payment_date: r.payment_date,
    credit_days: r.credit_days,
    remarks: r.remarks,
  },
});

/** Records followed by a total row; the label goes in the first column. */
function withTotal(rows: CollectionRecord[], columns: Column[], label = 'Total'): Row[] {
  return [...rows.map(toRow), { kind: 'total', cells: { [columns[0].key]: label, amount: sum(rows) } }];
}

/** One section per group (e.g. per collector), each with its own total. */
function groupedSections(rows: CollectionRecord[], key: (r: CollectionRecord) => string, columns: Column[]): Section[] {
  return [...groupBy(rows, key)]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([title, list]) => ({ title, columns, rows: withTotal(list, columns, `Total — ${title}`) }));
}

/** Records with a subtotal after each collection date, then a grand total. */
function dailySubtotals(rows: CollectionRecord[], columns: Column[]): Row[] {
  const out: Row[] = [];
  for (const [date, list] of groupBy(rows, (r) => r.collection_date)) {
    out.push(...list.map(toRow), { kind: 'subtotal', cells: { [columns[0].key]: `${formatDate(date)} subtotal`, amount: sum(list) } });
  }
  out.push({ kind: 'total', cells: { [columns[0].key]: 'Total', amount: sum(rows) } });
  return out;
}

async function names(p: ReportParams): Promise<string[]> {
  const parts: string[] = [];
  if (p.collectorId) parts.push((await getCollector(p.collectorId))?.name ?? '');
  if (p.customerId) parts.push((await getCustomer(p.customerId))?.name ?? '');
  if (p.paymentType) parts.push(PAYMENT_LABEL[p.paymentType]);
  if (p.invoice) parts.push(`Invoice "${p.invoice}"`);
  return parts.filter(Boolean);
}

// ─── Reports ──────────────────────────────────────────────────────────────────

const collectorMonthly: ReportDefinition = {
  slug: 'collector-monthly',
  title: 'Cash Collector-wise Monthly Collection Report',
  description: 'Each cash collector’s invoices for a month, with collector totals.',
  params: ['month', 'collector'],
  async build(p) {
    const rows = await getRecords({ collectorId: p.collectorId, from: `${p.month}-01`, to: monthEnd(p.month!) });
    const columns = cols('collection_date', 'reference_number', 'customer_name', 'invoice_number', 'invoice_date', 'amount', 'payment_type', 'cheque_number', 'payment_date', 'credit_days', 'remarks');
    return {
      title: this.title,
      subtitle: [monthLabel(p.month!), ...(await names(p))].join(' · '),
      summary: summary(rows),
      sections: groupedSections(rows, (r) => r.collector_name, columns),
    };
  },
};

const customerWise: ReportDefinition = {
  slug: 'customer-wise',
  title: 'Customer-wise Collection Report',
  description: 'Collections per customer for a date range, with customer totals and invoice search.',
  params: ['dateRange', 'customer', 'invoice'],
  async build(p) {
    const rows = await getRecords({ customerId: p.customerId, invoice: p.invoice, from: p.from, to: p.to });
    const columns = cols('invoice_number', 'invoice_date', 'payment_date', 'payment_type', 'cheque_number', 'amount', 'credit_days', 'collection_date', 'collector_name', 'reference_number');
    return {
      title: this.title,
      subtitle: [range(p.from, p.to), ...(await names(p))].join(' · '),
      summary: summary(rows),
      sections: groupedSections(rows, (r) => r.customer_name, columns),
    };
  },
};

const dateRange: ReportDefinition = {
  slug: 'date-range',
  title: 'Date-range Collection Report',
  description: 'All collections between two dates, optionally for one collector or payment type.',
  params: ['dateRange', 'collector', 'paymentType'],
  async build(p) {
    const rows = await getRecords({ collectorId: p.collectorId, paymentType: p.paymentType, from: p.from, to: p.to });
    const columns = cols('collection_date', 'collector_name', 'reference_number', 'customer_name', 'invoice_number', 'invoice_date', 'amount', 'payment_type', 'cheque_number', 'payment_date', 'credit_days');
    return {
      title: this.title,
      subtitle: [range(p.from, p.to), ...(await names(p))].join(' · '),
      summary: summary(rows),
      sections: [{ columns, rows: dailySubtotals(rows, columns) }],
    };
  },
};

const monthlyMaster: ReportDefinition = {
  slug: 'monthly-master',
  title: 'Monthly Master Collection Report',
  description: 'Cash, cheque and total collection for every month of the year, and per cash collector.',
  params: ['year'],
  async build(p) {
    const year = p.year!;
    const [months, byCollector] = await Promise.all([
      getMonthTotals(year),
      query(
        `SELECT c.name,
                COALESCE(SUM(i.amount) FILTER (WHERE i.payment_type = 'CASH'), 0)::float AS cash,
                COALESCE(SUM(i.amount) FILTER (WHERE i.payment_type = 'CHEQUE'), 0)::float AS cheque,
                COALESCE(SUM(i.amount), 0)::float AS total, COUNT(i.id)::int AS invoices
           FROM collections h JOIN collectors c ON c.id = h.collector_id JOIN collection_items i ON i.collection_id = h.id
          WHERE EXTRACT(YEAR FROM h.collection_date) = $1
          GROUP BY c.id, c.name ORDER BY total DESC`,
        [year]
      ),
    ]);
    const totals = months.reduce((t, m) => ({ cash: t.cash + m.cash, cheque: t.cheque + m.cheque, total: t.total + m.total }), { cash: 0, cheque: 0, total: 0 });
    const money = (key: string, label: string): Column => ({ key, label, type: 'money' });
    return {
      title: this.title,
      subtitle: String(year),
      summary: [
        { label: 'Total collection', value: formatAmount(totals.total) },
        { label: 'Cash', value: formatAmount(totals.cash) },
        { label: 'Cheque', value: formatAmount(totals.cheque) },
      ],
      sections: [
        {
          title: 'Month-wise collection',
          columns: [{ key: 'month', label: 'Month' }, money('cash', 'Cash'), money('cheque', 'Cheque'), money('total', 'Total')],
          rows: [
            ...months.map((m) => ({ cells: { month: monthLabel(m.month), cash: m.cash, cheque: m.cheque, total: m.total } })),
            { kind: 'total' as const, cells: { month: `Total ${year}`, cash: round(totals.cash), cheque: round(totals.cheque), total: round(totals.total) } },
          ],
        },
        {
          title: 'Cash collector-wise collection',
          columns: [{ key: 'name', label: 'Cash Collector' }, { key: 'invoices', label: 'Invoices', type: 'number' }, money('cash', 'Cash'), money('cheque', 'Cheque'), money('total', 'Total')],
          rows: [
            ...byCollector.map((c) => ({ cells: { name: c.name, invoices: c.invoices, cash: c.cash, cheque: c.cheque, total: c.total } })),
            { kind: 'total' as const, cells: { name: 'Total', invoices: byCollector.reduce((s, c) => s + c.invoices, 0), cash: round(totals.cash), cheque: round(totals.cheque), total: round(totals.total) } },
          ],
        },
      ],
    };
  },
};

const cashCheque: ReportDefinition = {
  slug: 'cash-cheque',
  title: 'Cash and Cheque Collection Report',
  description: 'Cash and cheque collections listed separately, with totals for each.',
  params: ['dateRange', 'collector'],
  async build(p) {
    const rows = await getRecords({ collectorId: p.collectorId, from: p.from, to: p.to });
    const cash = rows.filter((r) => r.payment_type === 'CASH');
    const cheque = rows.filter((r) => r.payment_type === 'CHEQUE');
    const cashCols = cols('collection_date', 'collector_name', 'reference_number', 'customer_name', 'invoice_number', 'invoice_date', 'payment_date', 'amount', 'credit_days');
    const chequeCols = cols('collection_date', 'collector_name', 'reference_number', 'customer_name', 'invoice_number', 'invoice_date', 'cheque_number', 'payment_date', 'amount', 'credit_days');
    return {
      title: this.title,
      subtitle: [range(p.from, p.to), ...(await names(p))].join(' · '),
      summary: summary(rows),
      sections: [
        { title: 'Cash collections', columns: cashCols.map((c) => (c.key === 'payment_date' ? { ...c, label: 'Cash Received Date' } : c)), rows: cash.length ? withTotal(cash, cashCols, 'Total cash') : [] },
        { title: 'Cheque collections', columns: chequeCols.map((c) => (c.key === 'payment_date' ? { ...c, label: 'Cheque Date' } : c)), rows: cheque.length ? withTotal(cheque, chequeCols, 'Total cheque') : [] },
      ],
    };
  },
};

const individualCollector: ReportDefinition = {
  slug: 'individual-collector',
  title: 'Individual Cash Collector Report',
  description: 'One cash collector’s collections for a day, a month or a date range.',
  params: ['collectorPeriod'],
  async build(p) {
    const [from, to] =
      p.period === 'day' ? [p.day, p.day] : p.period === 'month' ? [`${p.month}-01`, monthEnd(p.month!)] : [p.from, p.to];
    const rows = p.collectorId ? await getRecords({ collectorId: p.collectorId, from, to }) : [];
    const columns = cols('collection_date', 'reference_number', 'customer_name', 'invoice_number', 'invoice_date', 'amount', 'payment_type', 'cheque_number', 'payment_date', 'credit_days', 'remarks');
    const when = p.period === 'day' ? formatDate(p.day) : p.period === 'month' ? monthLabel(p.month!) : range(from, to);
    return {
      title: this.title,
      subtitle: [...(await names(p)), when].join(' · ') || 'Select a cash collector',
      summary: summary(rows),
      sections: [{ columns, rows: rows.length ? dailySubtotals(rows, columns) : [] }],
    };
  },
};

export const REPORTS: ReportDefinition[] = [collectorMonthly, customerWise, dateRange, monthlyMaster, cashCheque, individualCollector];

export const getReport = (slug: string) => REPORTS.find((r) => r.slug === slug);
