export type PaymentType = 'Cash' | 'Cheque';

export type UserRole = 'admin' | 'collector' | 'viewer';

export type EntityStatus = 'Active' | 'Inactive';

export type FillableColumn =
  | 'customerName'
  | 'invoiceNumber'
  | 'invoiceDate'
  | 'amount'
  | 'paymentType'
  | 'chequeNumber'
  | 'paymentDate';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  collectorId: string | null;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Collector {
  id: string;
  code: string;
  name: string;
  phone: string;
  email: string;
  territory: string;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionItem {
  id: string;
  lineNo: number;
  customerId: string | null;
  customerName: string;
  invoiceNumber: string;
  invoiceDate: string; // YYYY-MM-DD
  amount: number;
  paymentType: PaymentType;
  chequeNumber: string;
  paymentDate: string; // YYYY-MM-DD
  creditDays: number | null;
  remarks: string;
}

export interface CollectionBatch {
  id: string;
  collectionDate: string; // YYYY-MM-DD
  referenceNumber: string;
  collectorId: string;
  collectorName: string;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  items: CollectionItem[];
}

export interface FlattenedCollectionRecord {
  id: string;
  batchId: string;
  lineNo: number;
  collectionDate: string;
  referenceNumber: string;
  collectorId: string;
  collectorName: string;
  customerId: string | null;
  customerName: string;
  invoiceNumber: string;
  invoiceDate: string;
  amount: number;
  paymentType: PaymentType;
  chequeNumber: string;
  paymentDate: string;
  creditDays: number | null;
  remarks: string;
}

export interface MonthlyMetricPoint {
  monthKey: string; // YYYY-MM
  monthLabel: string; // Jan, Feb, ...
  monthFullName: string; // January 2026
  cash: number;
  cheque: number;
  total: number;
}

export interface CollectorComparisonPoint {
  collectorId: string;
  collectorName: string;
  cash: number;
  cheque: number;
  total: number;
}

export interface MasterDashboardData {
  year: number;
  selectedMonth: string; // YYYY-MM or 'all'
  selectedCollectorId: string; // 'all' or collector id
  // Strictly ONLY these three summary figures on Master Dashboard:
  totalMonthlyCollection: number;
  totalCashCollection: number;
  totalChequeCollection: number;
  collectorMonthlySeries: MonthlyMetricPoint[];
  overallMonthlySeries: MonthlyMetricPoint[];
  collectorComparison: CollectorComparisonPoint[];
  monthWiseSummary: MonthlyMetricPoint[];
  availableYears: number[];
}

export type ReportType =
  | 'collector-monthly'
  | 'customer-wise'
  | 'date-range'
  | 'monthly-master'
  | 'cash-cheque'
  | 'individual-collector';

export type CollectorPeriodMode = 'daily' | 'monthly' | 'date-range';

export interface ReportFilters {
  reportType: ReportType;
  collectorId?: string;
  customerId?: string;
  invoiceNumber?: string;
  paymentType?: 'All' | PaymentType;
  dateFrom?: string;
  dateTo?: string;
  month?: string; // YYYY-MM
  year?: number;
  day?: string; // YYYY-MM-DD
  collectorPeriodMode?: CollectorPeriodMode;
}

export interface CollectionGridRow {
  id: string;
  customerId: string | null;
  customerName: string;
  invoiceNumber: string;
  invoiceDate: string;
  amount: string; // string in grid for clean typing
  paymentType: PaymentType;
  chequeNumber: string;
  paymentDate: string;
  creditDays: number | null;
  remarks: string;
}
