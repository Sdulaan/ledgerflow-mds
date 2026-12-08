export type Role = 'ADMIN' | 'STANDARD';
export type PaymentType = 'CASH' | 'CHEQUE';

export const PAYMENT_LABEL: Record<PaymentType, string> = { CASH: 'Cash', CHEQUE: 'Cheque' };

export interface ActionResult<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
}

export interface Customer {
  id: string;
  name: string;
  address: string | null;
  contact_number: string | null;
  email: string | null;
  remarks: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Collector {
  id: string;
  name: string;
  contact_number: string | null;
  area: string | null;
  remarks: string | null;
  is_active: boolean;
  created_at: string;
}

export interface CollectionItem {
  id: string;
  line_no: number;
  customer_id: string;
  customer_name: string;
  invoice_number: string;
  invoice_date: string;
  amount: number;
  payment_type: PaymentType;
  cheque_number: string | null;
  payment_date: string;
  credit_days: number;
  remarks: string | null;
}

export interface Collection {
  id: string;
  collection_date: string;
  reference_number: string;
  collector_id: string;
  collector_name: string;
  created_by: string | null;
  created_by_name: string | null;
  updated_at: string | null;
  updated_by_name: string | null;
  items: CollectionItem[];
}

/** One invoice line together with its collection header, as used by lists and reports. */
export interface CollectionRecord extends CollectionItem {
  collection_id: string;
  collection_date: string;
  reference_number: string;
  collector_id: string;
  collector_name: string;
}

export interface AppUser {
  id: string;
  username: string;
  full_name: string | null;
  role: Role;
  collector_id: string | null;
  is_active: boolean;
  created_at: string;
}
