// Credit days and Fill Handle helpers, shared by the entry grid, server actions and reports.

/** Credit periods above this many days are shown bold and highlighted. */
export const CREDIT_DAYS_ALERT = 80;

const DAY = 86_400_000;

/** Credit days = payment date (cash received / cheque date) − invoice date. Null until both dates are valid. */
export function creditDays(invoiceDate: string | undefined, paymentDate: string | undefined): number | null {
  const a = toUtc(invoiceDate);
  const b = toUtc(paymentDate);
  return a === null || b === null ? null : Math.round((b - a) / DAY);
}

export const isLongCredit = (days: number | null | undefined) => typeof days === 'number' && days > CREDIT_DAYS_ALERT;

function toUtc(iso: string | undefined): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const date = new Date(t);
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d ? t : null;
}

/** 'INV-0041' + 2 → 'INV-0043' (keeps zero padding). Values without trailing digits are repeated. */
export function incrementTrailing(value: string, step: number): string {
  const m = /^(.*?)(\d+)$/.exec(value);
  if (!m || step === 0) return value;
  return `${m[1]}${String(Math.max(0, Number(m[2]) + step)).padStart(m[2].length, '0')}`;
}
