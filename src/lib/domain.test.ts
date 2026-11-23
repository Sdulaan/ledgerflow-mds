import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFillHandle,
  calculateCreditDays,
  canEditBatch,
  computeMasterDashboardData,
  filterCollectionRecords,
  flattenBatches,
  formatDisplayDate,
  isOverdueCreditDays,
  sanitizeSpreadsheetText,
  validateBatchInput,
} from './domain';
import { signSessionToken, verifySessionToken } from './auth';
import { createSeedBatches, createSeedCollectors } from './db/seed';
import {
  generateExcelReportBuffer,
  generatePdfReportBuffer,
} from './reports/export';
import type { CollectionGridRow, SessionUser } from './types';

test('calculateCreditDays matches PDF example (01.11.2026 to 20.11.2026 = 19 days)', () => {
  assert.equal(calculateCreditDays('2026-11-01', '2026-11-20'), 19);
  assert.equal(calculateCreditDays('2026-11-01', '2026-11-01'), 0);
  assert.equal(calculateCreditDays('2026-08-01', '2026-11-05'), 96);
  assert.equal(calculateCreditDays('invalid', '2026-11-20'), null);
  assert.equal(calculateCreditDays('2026-02-30', '2026-03-05'), null);
  assert.equal(formatDisplayDate('2026-11-01'), '01.11.2026');
});

test('isOverdueCreditDays highlights strictly more than 80 days', () => {
  assert.equal(isOverdueCreditDays(80), false);
  assert.equal(isOverdueCreditDays(81), true);
  assert.equal(isOverdueCreditDays(96), true);
  assert.equal(isOverdueCreditDays(19), false);
  assert.equal(isOverdueCreditDays(null), false);
});

test('applyFillHandle repeats values, clears cheque on Cash, increments series, and recalculates credit days', () => {
  const rows: CollectionGridRow[] = [
    {
      id: 'r1',
      customerId: 'cust-01',
      customerName: 'Apex Hardware & Supplies Ltd',
      invoiceNumber: 'INV-2026-0101',
      invoiceDate: '2026-08-10',
      amount: '50000',
      paymentType: 'Cash',
      chequeNumber: '',
      paymentDate: '2026-11-10',
      creditDays: 92,
      remarks: '',
    },
    {
      id: 'r2',
      customerId: null,
      customerName: '',
      invoiceNumber: '',
      invoiceDate: '2026-10-01',
      amount: '',
      paymentType: 'Cheque',
      chequeNumber: 'CHQ-1111',
      paymentDate: '2026-11-10',
      creditDays: 40,
      remarks: '',
    },
    {
      id: 'r3',
      customerId: null,
      customerName: '',
      invoiceNumber: '',
      invoiceDate: '2026-10-15',
      amount: '',
      paymentType: 'Cheque',
      chequeNumber: 'CHQ-2222',
      paymentDate: '2026-11-10',
      creditDays: 26,
      remarks: '',
    },
  ];

  // Fill Customer Name down
  const afterCustomer = applyFillHandle(rows, 0, [1, 2], 'customerName', 'copy');
  assert.equal(afterCustomer[1].customerName, 'Apex Hardware & Supplies Ltd');
  assert.equal(afterCustomer[2].customerId, 'cust-01');

  // Fill Invoice Number in series mode
  const afterInvoice = applyFillHandle(
    afterCustomer,
    0,
    [1, 2],
    'invoiceNumber',
    'series'
  );
  assert.equal(afterInvoice[1].invoiceNumber, 'INV-2026-0102');
  assert.equal(afterInvoice[2].invoiceNumber, 'INV-2026-0103');

  // Fill Payment Type = Cash clears Cheque Number on target rows
  const afterPaymentType = applyFillHandle(
    afterInvoice,
    0,
    [1, 2],
    'paymentType',
    'copy'
  );
  assert.equal(afterPaymentType[1].paymentType, 'Cash');
  assert.equal(afterPaymentType[1].chequeNumber, '');
  assert.equal(afterPaymentType[2].chequeNumber, '');

  // Fill Invoice Date recalculates Credit Days (>80d!)
  const afterInvDate = applyFillHandle(
    afterPaymentType,
    0,
    [1],
    'invoiceDate',
    'copy'
  );
  assert.equal(afterInvDate[1].invoiceDate, '2026-08-10');
  assert.equal(afterInvDate[1].creditDays, 92);
});

test('computeMasterDashboardData computes exact totals for all and individual collectors', () => {
  const batches = createSeedBatches();
  const collectors = createSeedCollectors();

  const novAll = computeMasterDashboardData(
    batches,
    collectors,
    2026,
    '2026-11',
    'all'
  );
  assert.equal(
    novAll.totalMonthlyCollection,
    novAll.totalCashCollection + novAll.totalChequeCollection
  );
  assert.ok(novAll.totalMonthlyCollection > 0);
  assert.equal(novAll.monthWiseSummary.length, 12);

  const novCol1 = computeMasterDashboardData(
    batches,
    collectors,
    2026,
    '2026-11',
    'col-01'
  );
  const novPoint = novCol1.collectorMonthlySeries.find(
    (m) => m.monthKey === '2026-11'
  );
  assert.ok(novPoint);
  assert.equal(novPoint.cash, 145000);
  assert.equal(novPoint.cheque, 398900);
  assert.equal(novPoint.total, 543900);
});

test('filterCollectionRecords filters by customer, date range, and invoice number', () => {
  const flat = flattenBatches(createSeedBatches());
  const byInv = filterCollectionRecords(flat, { invoiceNumber: 'INV-2026-1101' });
  assert.equal(byInv.length, 1);
  assert.equal(byInv[0].creditDays, 19);

  const byCustomerRange = filterCollectionRecords(flat, {
    customerId: 'cust-01',
    dateFrom: '2026-10-01',
    dateTo: '2026-11-30',
  });
  assert.equal(byCustomerRange.length, 2);
});

test('RBAC canEditBatch enforces admin vs collector ownership vs viewer read-only', () => {
  const admin: SessionUser = {
    id: 'u1',
    name: 'Admin',
    email: 'a@x',
    role: 'admin',
    collectorId: null,
  };
  const collector1: SessionUser = {
    id: 'u2',
    name: 'Kamal',
    email: 'k@x',
    role: 'collector',
    collectorId: 'col-01',
  };
  const viewer: SessionUser = {
    id: 'u3',
    name: 'Audit',
    email: 'v@x',
    role: 'viewer',
    collectorId: null,
  };

  assert.equal(canEditBatch(admin, { collectorId: 'col-02' }), true);
  assert.equal(canEditBatch(collector1, { collectorId: 'col-01' }), true);
  assert.equal(canEditBatch(collector1, { collectorId: 'col-02' }), false);
  assert.equal(canEditBatch(viewer, { collectorId: 'col-01' }), false);
});

test('validateBatchInput rejects missing cheque number on Cheque payments', () => {
  const invalid = validateBatchInput({
    collectionDate: '2026-11-20',
    referenceNumber: 'REF-01',
    collectorId: 'col-01',
    items: [
      {
        customerName: 'Apex Hardware',
        invoiceNumber: 'INV-1',
        invoiceDate: '2026-11-01',
        amount: 1000,
        paymentType: 'Cheque',
        chequeNumber: '',
        paymentDate: '2026-11-20',
      },
    ],
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.some((e) => e.includes('Cheque Number')));
});

test('jose JWT session signing and verification roundtrip', async () => {
  const user: SessionUser = {
    id: 'usr-admin',
    name: 'Finance Admin',
    email: 'admin@ledgerflow.local',
    role: 'admin',
    collectorId: null,
  };
  const token = await signSessionToken(user);
  assert.ok(token.split('.').length === 3);
  const verified = await verifySessionToken(token);
  assert.deepEqual(verified, { ...user, canSwitchRole: true });
  assert.equal(await verifySessionToken(`${token}tampered`), null);
});

test('ExcelJS and jsPDF generate valid binary report files and sanitize formulas', async () => {
  assert.equal(sanitizeSpreadsheetText('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  const records = flattenBatches(createSeedBatches()).slice(0, 5);

  const xlsxBytes = await generateExcelReportBuffer({
    reportType: 'customer-wise',
    title: 'Customer-wise Collection Report',
    subtitle: 'Test Export',
    records,
  });
  // XLSX files are ZIP archives starting with PK (0x50, 0x4B)
  assert.equal(xlsxBytes[0], 0x50);
  assert.equal(xlsxBytes[1], 0x4b);

  const pdfBytes = generatePdfReportBuffer({
    reportType: 'customer-wise',
    title: 'Customer-wise Collection Report',
    subtitle: 'Test Export',
    records,
  });
  const pdfHeader = new TextDecoder().decode(pdfBytes.slice(0, 5));
  assert.equal(pdfHeader, '%PDF-');
});

test('resolveCustomerLinks links by name and rejects unknown customers', async () => {
  const { resolveCustomerLinks } = await import('./domain');
  const customers = [{ id: 'c1', name: 'Acme Traders' }];
  const ok = resolveCustomerLinks(
    [{ customerId: null, customerName: ' acme traders ' }],
    customers
  );
  assert.equal(ok.errors.length, 0);
  assert.equal(ok.items[0].customerId, 'c1');
  assert.equal(ok.items[0].customerName, 'Acme Traders');

  const bad = resolveCustomerLinks(
    [{ customerId: null, customerName: 'Unknown Co' }],
    customers
  );
  assert.equal(bad.errors.length, 1);
});
