/** `days` = credit days: values over the alert limit are bold and highlighted. */
export type ColumnType = 'text' | 'date' | 'money' | 'number' | 'days';

export interface Column {
  key: string;
  label: string;
  type?: ColumnType;
}

export type Cell = string | number | null;

export interface Row {
  cells: Record<string, Cell>;
  /** subtotal = group subtotal, total = section total */
  kind?: 'data' | 'subtotal' | 'total';
}

export interface Section {
  title?: string;
  columns: Column[];
  rows: Row[];
}

export interface ReportData {
  title: string;
  subtitle: string;
  summary: { label: string; value: string }[];
  sections: Section[];
}

export type ParamKind = 'month' | 'year' | 'dateRange' | 'collector' | 'customer' | 'invoice' | 'paymentType' | 'collectorPeriod';

export interface ReportParams {
  from?: string;
  to?: string;
  month?: string;
  year?: number;
  day?: string;
  collectorId?: string;
  customerId?: string;
  invoice?: string;
  paymentType?: 'CASH' | 'CHEQUE';
  /** Individual collector report: one day, one month or a date range. */
  period?: 'day' | 'month' | 'range';
}

export interface ReportDefinition {
  slug: string;
  title: string;
  description: string;
  params: ParamKind[];
  build: (params: ReportParams) => Promise<ReportData>;
}
