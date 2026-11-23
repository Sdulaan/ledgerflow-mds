import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  formatAmount,
  formatDisplayDate,
  isOverdueCreditDays,
  sanitizeSpreadsheetText,
  summarizeAmounts,
} from '../domain';
import type {
  FlattenedCollectionRecord,
  MonthlyMetricPoint,
  ReportType,
} from '../types';

export interface ReportExportPayload {
  reportType: ReportType;
  title: string;
  subtitle: string;
  records: FlattenedCollectionRecord[];
  monthlySummary?: MonthlyMetricPoint[];
}

export function getReportLabel(reportType: ReportType): string {
  switch (reportType) {
    case 'collector-monthly':
      return 'Cash Collector-wise Monthly Collection Report';
    case 'customer-wise':
      return 'Customer-wise Collection Report';
    case 'date-range':
      return 'Date-range Collection Report';
    case 'monthly-master':
      return 'Monthly Master Collection Report';
    case 'cash-cheque':
      return 'Cash and Cheque Collection Report';
    case 'individual-collector':
      return 'Individual Cash Collector Report';
  }
}

export function buildSafeFilename(
  reportType: ReportType,
  ext: 'xlsx' | 'pdf'
): string {
  const safeSlug = reportType.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
  const stamp = new Date().toISOString().slice(0, 10);
  return `ledgerflow-${safeSlug}-${stamp}.${ext}`;
}

export async function generateExcelReportBuffer(
  payload: ReportExportPayload
): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'LedgerFlow Collection Report Management System';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Collection Report', {
    views: [{ state: 'frozen', ySplit: 6 }],
  });

  const totals = summarizeAmounts(payload.records);

  // Title Block
  sheet.mergeCells('A1:L1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = sanitizeSpreadsheetText(payload.title);
  titleCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FF0F172A' } };

  sheet.mergeCells('A2:L2');
  const subCell = sheet.getCell('A2');
  subCell.value = sanitizeSpreadsheetText(payload.subtitle);
  subCell.font = { name: 'Calibri', size: 10, color: { argb: 'FF475569' } };

  sheet.mergeCells('A3:L3');
  const summaryCell = sheet.getCell('A3');
  summaryCell.value = `Total Collection: ${formatAmount(totals.total)}   |   Cash: ${formatAmount(totals.cash)}   |   Cheque: ${formatAmount(totals.cheque)}`;
  summaryCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E3A8A' } };

  sheet.addRow([]);

  if (
    payload.reportType === 'monthly-master' &&
    payload.monthlySummary &&
    payload.monthlySummary.length > 0
  ) {
    const headerRow = sheet.addRow([
      'Month',
      'Cash Collection',
      'Cheque Collection',
      'Total Collection',
    ]);
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF0F172A' },
      };
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
    });

    let sumCash = 0;
    let sumCheque = 0;
    let sumTotal = 0;
    for (const m of payload.monthlySummary) {
      sumCash += m.cash;
      sumCheque += m.cheque;
      sumTotal += m.total;
      const r = sheet.addRow([m.monthFullName, m.cash, m.cheque, m.total]);
      r.getCell(2).numFmt = '#,##0.00';
      r.getCell(3).numFmt = '#,##0.00';
      r.getCell(4).numFmt = '#,##0.00';
    }

    const totalRow = sheet.addRow(['Annual Total', sumCash, sumCheque, sumTotal]);
    totalRow.font = { bold: true };
    totalRow.getCell(2).numFmt = '#,##0.00';
    totalRow.getCell(3).numFmt = '#,##0.00';
    totalRow.getCell(4).numFmt = '#,##0.00';

    sheet.columns = [
      { width: 24 },
      { width: 20 },
      { width: 20 },
      { width: 20 },
    ];
  } else {
    const headers = [
      'No.',
      'Collection Date',
      'Reference No.',
      'Cash Collector',
      'Customer Name',
      'Invoice Number',
      'Invoice Date',
      'Amount',
      'Payment Type',
      'Cheque Number',
      'Payment Date',
      'Credit Days',
      'Remarks',
    ];
    const headerRow = sheet.addRow(headers);
    headerRow.height = 24;
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF0F172A' },
      };
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
    });

    payload.records.forEach((rec, idx) => {
      const overdue = isOverdueCreditDays(rec.creditDays);
      const row = sheet.addRow([
        idx + 1,
        formatDisplayDate(rec.collectionDate),
        sanitizeSpreadsheetText(rec.referenceNumber),
        sanitizeSpreadsheetText(rec.collectorName),
        sanitizeSpreadsheetText(rec.customerName),
        sanitizeSpreadsheetText(rec.invoiceNumber),
        formatDisplayDate(rec.invoiceDate),
        rec.amount,
        rec.paymentType,
        sanitizeSpreadsheetText(rec.chequeNumber || '—'),
        formatDisplayDate(rec.paymentDate),
        rec.creditDays !== null ? rec.creditDays : '—',
        sanitizeSpreadsheetText(rec.remarks),
      ]);

      // Numeric credit days (sortable/summable) shown as "N days"
      row.getCell(12).numFmt = overdue ? '0" days (>80d)"' : '0" days"';
      row.getCell(12).alignment = { horizontal: 'right' };
      row.getCell(8).numFmt = '#,##0.00';
      row.getCell(8).alignment = { horizontal: 'right' };

      if (overdue) {
        const creditCell = row.getCell(12);
        creditCell.font = {
          name: 'Calibri',
          size: 10,
          bold: true,
          color: { argb: 'FFB91C1C' },
        };
        creditCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFEE2E2' },
        };
      }
    });

    const totalsRow = sheet.addRow([
      '',
      '',
      '',
      '',
      '',
      '',
      'TOTAL',
      totals.total,
      `Cash: ${formatAmount(totals.cash)}`,
      `Cheque: ${formatAmount(totals.cheque)}`,
      '',
      '',
      '',
    ]);
    totalsRow.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    totalsRow.getCell(8).numFmt = '#,##0.00';
    totalsRow.getCell(8).alignment = { horizontal: 'right' };
    totalsRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF1F5F9' },
      };
    });

    sheet.columns = [
      { width: 6 },
      { width: 14 },
      { width: 18 },
      { width: 22 },
      { width: 28 },
      { width: 16 },
      { width: 13 },
      { width: 15 },
      { width: 13 },
      { width: 15 },
      { width: 13 },
      { width: 16 },
      { width: 26 },
    ];
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(arrayBuffer as ArrayBuffer);
}

export function generatePdfReportBuffer(
  payload: ReportExportPayload
): Uint8Array {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
  });

  const totals = summarizeAmounts(payload.records);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(payload.title, 40, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(payload.subtitle, 40, 58);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(30, 58, 138);
  doc.text(
    `Total Collection: ${formatAmount(totals.total)}   |   Cash: ${formatAmount(totals.cash)}   |   Cheque: ${formatAmount(totals.cheque)}`,
    40,
    76
  );

  if (
    payload.reportType === 'monthly-master' &&
    payload.monthlySummary &&
    payload.monthlySummary.length > 0
  ) {
    let sumCash = 0;
    let sumCheque = 0;
    let sumTotal = 0;
    const body = payload.monthlySummary.map((m) => {
      sumCash += m.cash;
      sumCheque += m.cheque;
      sumTotal += m.total;
      return [
        m.monthFullName,
        formatAmount(m.cash),
        formatAmount(m.cheque),
        formatAmount(m.total),
      ];
    });
    body.push([
      'Annual Total',
      formatAmount(sumCash),
      formatAmount(sumCheque),
      formatAmount(sumTotal),
    ]);

    autoTable(doc, {
      startY: 92,
      head: [['Month', 'Cash Collection', 'Cheque Collection', 'Total Collection']],
      body,
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 9 },
      styles: { fontSize: 9, cellPadding: 6 },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right', fontStyle: 'bold' },
      },
    });
  } else {
    const body = payload.records.map((rec, idx) => {
      const overdue = isOverdueCreditDays(rec.creditDays);
      return [
        String(idx + 1),
        formatDisplayDate(rec.collectionDate),
        rec.referenceNumber,
        rec.collectorName,
        rec.customerName,
        rec.invoiceNumber,
        formatDisplayDate(rec.invoiceDate),
        formatAmount(rec.amount),
        rec.paymentType,
        rec.chequeNumber || '—',
        formatDisplayDate(rec.paymentDate),
        rec.creditDays !== null
          ? overdue
            ? `${rec.creditDays}d (>80d)`
            : `${rec.creditDays}d`
          : '—',
        rec.remarks,
      ];
    });

    autoTable(doc, {
      startY: 92,
      head: [
        [
          '#',
          'Col. Date',
          'Ref No.',
          'Collector',
          'Customer',
          'Invoice No.',
          'Inv. Date',
          'Amount',
          'Type',
          'Cheque No.',
          'Pay Date',
          'Credit Days',
          'Remarks',
        ],
      ],
      body,
      foot: [
        [
          '',
          '',
          '',
          '',
          '',
          '',
          'TOTAL',
          formatAmount(totals.total),
          `Cash ${formatAmount(totals.cash)}`,
          `Chq ${formatAmount(totals.cheque)}`,
          '',
          '',
          '',
        ],
      ],
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 7.5 },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 7.5,
      },
      styles: { fontSize: 7.5, cellPadding: 4, overflow: 'linebreak' },
      columnStyles: {
        0: { cellWidth: 22, halign: 'center' },
        7: { halign: 'right' },
        11: { halign: 'right' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 11) {
          const rec = payload.records[data.row.index];
          if (rec && isOverdueCreditDays(rec.creditDays)) {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.textColor = [185, 28, 28];
            data.cell.styles.fillColor = [254, 226, 226];
          }
        }
      },
    });
  }

  const arrayBuffer = doc.output('arraybuffer');
  return new Uint8Array(arrayBuffer);
}
