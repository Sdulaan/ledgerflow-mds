'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { deleteCollection, saveCollection, type CollectionLineInput } from '@/actions/collectionActions';
import { quickAddCustomer } from '@/actions/masterActions';
import ConfirmButton from '@/components/ConfirmButton';
import DateInput from '@/components/DateInput';
import CustomerCell, { type CustomerOption } from '@/components/collections/CustomerCell';
import { creditDays, incrementTrailing, isLongCredit } from '@/lib/credit';
import { formatNumber } from '@/lib/format';
import { alertError, alertSuccess, btnPrimary, btnSecondary, btnSmall, card, cn, input, label } from '@/lib/ui';
import type { Collection, PaymentType } from '@/types';

interface Row {
  key: string;
  customerId: string;
  customerName: string;
  invoiceNumber: string;
  invoiceDate: string;
  amount: string;
  paymentType: PaymentType;
  chequeNumber: string;
  paymentDate: string;
  remarks: string;
}

/** Grid columns in the required order (after No.), with whether each has a Fill Handle. */
const COLUMNS = [
  { key: 'customer', label: 'Customer Name', fill: true, width: 'min-w-56' },
  { key: 'invoiceNumber', label: 'Invoice Number', fill: true, width: 'min-w-32' },
  { key: 'invoiceDate', label: 'Invoice Date', fill: true, width: 'min-w-36' },
  { key: 'amount', label: 'Amount', fill: true, width: 'min-w-32' },
  { key: 'paymentType', label: 'Payment Type', fill: true, width: 'min-w-28' },
  { key: 'chequeNumber', label: 'Cheque Number', fill: true, width: 'min-w-32' },
  { key: 'paymentDate', label: 'Payment Date', fill: true, width: 'min-w-36' },
  { key: 'remarks', label: 'Remarks', fill: false, width: 'min-w-48' },
] as const;
type ColumnKey = (typeof COLUMNS)[number]['key'];
const COL_INDEX = Object.fromEntries(COLUMNS.map((c, i) => [c.key, i])) as Record<ColumnKey, number>;

const DRAFT_KEY = 'collection-draft';
let seq = 0;
const newKey = () => `r${Date.now()}-${seq++}`;
const blankRow = (): Row => ({
  key: newKey(), customerId: '', customerName: '', invoiceNumber: '', invoiceDate: '', amount: '',
  paymentType: 'CASH', chequeNumber: '', paymentDate: '', remarks: '',
});
const isBlank = (r: Row) =>
  !r.customerName && !r.invoiceNumber && !r.invoiceDate && !r.amount && !r.chequeNumber && !r.paymentDate && !r.remarks;
const toNumber = (v: string) => Number(v.replace(/,/g, ''));

/** Copies one column of `source` into `row`, as Excel's fill handle does. */
function fillCell(row: Row, source: Row, col: ColumnKey, step: number, series: boolean): Row {
  switch (col) {
    case 'customer':
      return { ...row, customerName: source.customerName, customerId: source.customerId };
    case 'invoiceNumber':
      return { ...row, invoiceNumber: series ? incrementTrailing(source.invoiceNumber, step) : source.invoiceNumber };
    case 'invoiceDate':
      return { ...row, invoiceDate: source.invoiceDate };
    case 'amount':
      return { ...row, amount: source.amount };
    case 'paymentType':
      return { ...row, paymentType: source.paymentType, chequeNumber: source.paymentType === 'CASH' ? '' : row.chequeNumber };
    case 'chequeNumber':
      return row.paymentType === 'CHEQUE'
        ? { ...row, chequeNumber: series ? incrementTrailing(source.chequeNumber, step) : source.chequeNumber }
        : row;
    case 'paymentDate':
      return { ...row, paymentDate: source.paymentDate };
    default:
      return row;
  }
}

interface CollectionFormProps {
  collection?: Collection;
  customers: CustomerOption[];
  collectors: { id: string; name: string }[];
  defaultCollectorId?: string;
  today: string;
  readOnly?: boolean;
  canDelete?: boolean;
}

export default function CollectionForm({ collection, customers: initialCustomers, collectors, defaultCollectorId, today, readOnly = false, canDelete = false }: CollectionFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [customers, setCustomers] = useState(initialCustomers);
  const [date, setDate] = useState(collection?.collection_date ?? today);
  const [reference, setReference] = useState(collection?.reference_number ?? '');
  const [collectorId, setCollectorId] = useState(collection?.collector_id ?? defaultCollectorId ?? (collectors.length === 1 ? collectors[0].id : ''));
  const [rows, setRows] = useState<Row[]>(() =>
    collection
      ? collection.items.map((i) => ({
          key: newKey(),
          customerId: i.customer_id,
          customerName: i.customer_name,
          invoiceNumber: i.invoice_number,
          invoiceDate: i.invoice_date,
          amount: i.amount.toFixed(2),
          paymentType: i.payment_type,
          chequeNumber: i.cheque_number ?? '',
          paymentDate: i.payment_date,
          remarks: i.remarks ?? '',
        }))
      : Array.from({ length: 5 }, blankRow)
  );
  const [dirty, setDirty] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [restored, setRestored] = useState(false);
  const [activeCell, setActiveCell] = useState<{ r: number; c: ColumnKey } | null>(null);
  const [drag, setDrag] = useState<{ from: number; to: number; col: ColumnKey } | null>(null);

  // ── Unsaved work: warn before leaving, and keep a draft of a new collection in this browser ──
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    if (collection || readOnly) return;
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return;
    try {
      const d = JSON.parse(raw) as { date: string; reference: string; collectorId: string; rows: Row[] };
      if (!d.rows?.some((r) => !isBlank(r))) return;
      /* eslint-disable react-hooks/set-state-in-effect -- restoring browser-only state after hydration */
      setDate(d.date);
      setReference(d.reference);
      if (collectors.some((c) => c.id === d.collectorId)) setCollectorId(d.collectorId);
      setRows(d.rows.map((r) => ({ ...r, key: newKey() })));
      setRestored(true);
      setDirty(true);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {
      localStorage.removeItem(DRAFT_KEY);
    }
  }, [collection, readOnly, collectors]);

  useEffect(() => {
    if (collection || !dirty) return;
    const t = setTimeout(() => localStorage.setItem(DRAFT_KEY, JSON.stringify({ date, reference, collectorId, rows })), 400);
    return () => clearTimeout(t);
  }, [collection, dirty, date, reference, collectorId, rows]);

  const touch = () => {
    setDirty(true);
    setResult(null);
  };

  const updateRow = (index: number, patch: Partial<Row>) => {
    touch();
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const addRows = (n = 1) => {
    touch();
    setRows((prev) => [...prev, ...Array.from({ length: n }, blankRow)]);
  };

  const removeRow = (index: number) => {
    touch();
    setRows((prev) => (prev.length === 1 ? [blankRow()] : prev.filter((_, i) => i !== index)));
    setActiveCell(null);
  };

  // ── Fill Handle ──────────────────────────────────────────────────────────
  const applyFill = useCallback((col: ColumnKey, from: number, targets: number[], series: boolean) => {
    if (targets.length === 0) return;
    setDirty(true);
    setResult(null);
    setRows((prev) => prev.map((row, i) => (targets.includes(i) ? fillCell(row, prev[from], col, i - from, series) : row)));
  }, []);

  const dragFrom = drag?.from;
  const dragCol = drag?.col;
  useEffect(() => {
    if (dragFrom === undefined || !dragCol) return;
    let to = dragFrom;
    const move = (e: MouseEvent) => {
      const tr = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('tr[data-row]');
      if (!tr) return;
      to = Number(tr.dataset.row);
      setDrag({ from: dragFrom, to, col: dragCol });
    };
    const up = (e: MouseEvent) => {
      setDrag(null);
      if (to === dragFrom) return;
      const [lo, hi] = dragFrom < to ? [dragFrom + 1, to] : [to, dragFrom - 1];
      // Plain drag copies the value; Ctrl + drag continues a number series (INV-001, INV-002 …).
      applyFill(dragCol, dragFrom, Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), e.ctrlKey || e.metaKey);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up, { once: true });
    document.body.style.userSelect = 'none';
    return () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      document.body.style.userSelect = '';
    };
  }, [dragFrom, dragCol, applyFill]);

  const inDrag = (r: number, col: ColumnKey) =>
    !!drag && drag.col === col && r >= Math.min(drag.from, drag.to) && r <= Math.max(drag.from, drag.to);

  const fillHandle = (r: number, col: ColumnKey) => {
    const showing = drag ? drag.col === col && drag.to === r : activeCell?.r === r && activeCell.c === col;
    if (readOnly || !showing) return null;
    return (
      <span
        role="button"
        aria-label="Fill handle"
        title="Drag to fill · Ctrl + drag for a series · Double-click to fill down"
        onMouseDown={(e) => {
          e.preventDefault();
          setDrag({ from: r, to: r, col });
        }}
        onDoubleClick={() => applyFill(col, r, rows.map((_, i) => i).filter((i) => i > r), false)}
        className="absolute -bottom-[5px] -right-[5px] z-10 h-2.5 w-2.5 cursor-crosshair border-2 border-surface bg-brand"
      />
    );
  };

  // ── Keyboard: arrows / Enter move between rows, Ctrl+D fills from the row above ──
  const focusCell = (r: number, c: number) => {
    const el = document.getElementById(`cell-${r}-${c}`) as HTMLInputElement | HTMLSelectElement | null;
    el?.focus();
    if (el instanceof HTMLInputElement) el.select();
  };

  const cellKeys = (r: number, col: ColumnKey) => (e: React.KeyboardEvent<HTMLElement>) => {
    const c = COL_INDEX[col];
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && COLUMNS[c].fill) {
      e.preventDefault();
      if (r > 0) applyFill(col, r - 1, [r], false);
      return;
    }
    if (e.target instanceof HTMLSelectElement && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) return;
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      if (r === rows.length - 1) {
        if (e.key === 'Enter') {
          addRows();
          setTimeout(() => focusCell(r + 1, c));
        }
      } else focusCell(r + 1, c);
    } else if (e.key === 'ArrowUp' && r > 0) {
      e.preventDefault();
      focusCell(r - 1, c);
    }
  };

  // ── Save ─────────────────────────────────────────────────────────────────
  const filled = rows.filter((r) => !isBlank(r));
  const totals = filled.reduce(
    (t, r) => {
      const n = toNumber(r.amount);
      if (!Number.isFinite(n)) return t;
      return r.paymentType === 'CASH' ? { ...t, cash: t.cash + n } : { ...t, cheque: t.cheque + n };
    },
    { cash: 0, cheque: 0 }
  );

  const save = () => {
    setResult(null);
    const lines: CollectionLineInput[] = filled.map((r) => ({
      customerId: r.customerId,
      invoiceNumber: r.invoiceNumber,
      invoiceDate: r.invoiceDate,
      amount: r.amount,
      paymentType: r.paymentType,
      chequeNumber: r.chequeNumber,
      paymentDate: r.paymentDate,
      remarks: r.remarks,
    }));
    startTransition(async () => {
      try {
        const res = await saveCollection({ id: collection?.id, collectionDate: date, referenceNumber: reference, collectorId, lines });
        setResult({ ok: res.success, text: res.message });
        if (!res.success) return;
        setDirty(false);
        if (collection) router.refresh();
        else {
          localStorage.removeItem(DRAFT_KEY);
          router.push(`/collections/${res.data}`);
        }
      } catch {
        setResult({ ok: false, text: 'Could not save. Check your connection and try again — your entries are still here.' });
      }
    });
  };

  const discardDraft = () => {
    localStorage.removeItem(DRAFT_KEY);
    setRows(Array.from({ length: 5 }, blankRow));
    setReference('');
    setDate(today);
    setRestored(false);
    setDirty(false);
  };

  const cell = 'w-full rounded-none border-0 bg-transparent px-2.5 py-2 text-sm text-fg placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-inset focus:ring-brand disabled:cursor-not-allowed disabled:opacity-40';
  const tdBase = 'relative border-b border-r border-line p-0 align-middle';

  return (
    <div className="space-y-5">
      {restored && (
        <div className={cn(alertSuccess, 'flex flex-wrap items-center justify-between gap-2')}>
          Unsaved entry restored.
          <button type="button" onClick={discardDraft} className="font-semibold underline">Discard</button>
        </div>
      )}

      <fieldset disabled={readOnly} className={`${card} grid grid-cols-1 gap-4 p-5 sm:grid-cols-3`}>
        <div>
          <label htmlFor="collection_date" className={label}>Collection Date *</label>
          <DateInput id="collection_date" defaultValue={date} onValueChange={(v) => { touch(); setDate(v ?? ''); }} required />
        </div>
        <div>
          <label htmlFor="reference_number" className={label}>Reference Number *</label>
          <input id="reference_number" value={reference} onChange={(e) => { touch(); setReference(e.target.value); }} required maxLength={100} className={input} />
        </div>
        <div>
          <label htmlFor="collector_id" className={label}>Cash Collector Name *</label>
          <select id="collector_id" value={collectorId} onChange={(e) => { touch(); setCollectorId(e.target.value); }} required className={input}>
            {collectors.length !== 1 && <option value="">Select collector…</option>}
            {collectors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </fieldset>

      <section className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr className="bg-surface-2">
                <th className="w-12 border-b border-r border-line px-2 py-2.5 text-center text-xs font-semibold uppercase tracking-wide text-muted">No.</th>
                {COLUMNS.slice(0, 7).map((c) => (
                  <th key={c.key} className={cn('border-b border-r border-line px-2.5 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted', c.width, c.key === 'amount' && 'text-right')}>{c.label}</th>
                ))}
                <th className="w-24 border-b border-r border-line px-2.5 py-2.5 text-right text-xs font-semibold uppercase tracking-wide text-muted">Credit Days</th>
                <th className={cn('border-b border-r border-line px-2.5 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted', COLUMNS[7].width)}>Remarks</th>
                {!readOnly && <th className="w-10 border-b border-line"><span className="sr-only">Remove</span></th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => {
                const days = creditDays(row.invoiceDate, row.paymentDate);
                const long = isLongCredit(days);
                const tdFor = (col: ColumnKey, extra?: string) => ({
                  onFocus: () => setActiveCell({ r, c: col }),
                  className: cn(tdBase, inDrag(r, col) && 'bg-brand-soft', extra),
                });
                return (
                  <tr key={row.key} data-row={r} className="hover:bg-surface-2/40">
                    <td className="border-b border-r border-line bg-surface-2/60 px-2 text-center text-xs tabular-nums text-subtle">{r + 1}</td>
                    <td {...tdFor('customer')}>
                      <CustomerCell
                        id={`cell-${r}-0`}
                        value={row.customerName}
                        customerId={row.customerId}
                        customers={customers}
                        disabled={readOnly}
                        className={cell}
                        onChange={(name, id) => updateRow(r, { customerName: name, customerId: id })}
                        onCreate={async (name) => {
                          const res = await quickAddCustomer(name);
                          if (!res.success || !res.data) {
                            setResult({ ok: false, text: res.message });
                            return null;
                          }
                          const option = { ...res.data, is_active: true };
                          setCustomers((prev) => (prev.some((c) => c.id === option.id) ? prev : [...prev, option].sort((a, b) => a.name.localeCompare(b.name))));
                          return option;
                        }}
                        onKeyDown={cellKeys(r, 'customer')}
                      />
                      {fillHandle(r, 'customer')}
                    </td>
                    <td {...tdFor('invoiceNumber')}>
                      <input id={`cell-${r}-1`} value={row.invoiceNumber} disabled={readOnly} maxLength={100} autoComplete="off"
                        onChange={(e) => updateRow(r, { invoiceNumber: e.target.value })} onKeyDown={cellKeys(r, 'invoiceNumber')} className={cell} />
                      {fillHandle(r, 'invoiceNumber')}
                    </td>
                    <td {...tdFor('invoiceDate')}>
                      <div onKeyDown={cellKeys(r, 'invoiceDate')}>
                        <DateInput id={`cell-${r}-2`} defaultValue={row.invoiceDate} disabled={readOnly} aria-label={`Row ${r + 1} invoice date`}
                          onValueChange={(v) => updateRow(r, { invoiceDate: v ?? '' })} className={cn(cell, 'pr-8')} />
                      </div>
                      {fillHandle(r, 'invoiceDate')}
                    </td>
                    <td {...tdFor('amount')}>
                      <input id={`cell-${r}-3`} value={row.amount} disabled={readOnly} inputMode="decimal" autoComplete="off" placeholder="0.00"
                        onChange={(e) => updateRow(r, { amount: e.target.value.replace(/[^\d.,]/g, '') })}
                        onBlur={(e) => { const n = toNumber(e.target.value); if (e.target.value && Number.isFinite(n)) updateRow(r, { amount: n.toFixed(2) }); }}
                        onKeyDown={cellKeys(r, 'amount')} className={cn(cell, 'text-right tabular-nums')} />
                      {fillHandle(r, 'amount')}
                    </td>
                    <td {...tdFor('paymentType')}>
                      <select id={`cell-${r}-4`} value={row.paymentType} disabled={readOnly} aria-label={`Row ${r + 1} payment type`}
                        onChange={(e) => { const t = e.target.value as PaymentType; updateRow(r, { paymentType: t, ...(t === 'CASH' && { chequeNumber: '' }) }); }}
                        onKeyDown={cellKeys(r, 'paymentType')} className={cell}>
                        <option value="CASH">Cash</option>
                        <option value="CHEQUE">Cheque</option>
                      </select>
                      {fillHandle(r, 'paymentType')}
                    </td>
                    <td {...tdFor('chequeNumber', row.paymentType === 'CASH' ? 'bg-surface-2/50' : undefined)}>
                      <input id={`cell-${r}-5`} value={row.chequeNumber} disabled={readOnly || row.paymentType === 'CASH'} maxLength={100} autoComplete="off"
                        onChange={(e) => updateRow(r, { chequeNumber: e.target.value })} onKeyDown={cellKeys(r, 'chequeNumber')} className={cell} />
                      {row.paymentType === 'CHEQUE' && fillHandle(r, 'chequeNumber')}
                    </td>
                    <td {...tdFor('paymentDate')}>
                      <div onKeyDown={cellKeys(r, 'paymentDate')}>
                        <DateInput id={`cell-${r}-6`} defaultValue={row.paymentDate} disabled={readOnly} aria-label={`Row ${r + 1} payment date`}
                          onValueChange={(v) => updateRow(r, { paymentDate: v ?? '' })} className={cn(cell, 'pr-8')} />
                      </div>
                      {fillHandle(r, 'paymentDate')}
                    </td>
                    <td className={cn('border-b border-r border-line px-2.5 text-right tabular-nums', long ? 'bg-bounced-soft font-bold text-bounced' : 'text-fg', days !== null && days < 0 && 'text-bounced')}>
                      {days ?? <span className="text-subtle">—</span>}
                    </td>
                    <td {...tdFor('remarks')}>
                      <input id={`cell-${r}-7`} value={row.remarks} disabled={readOnly} maxLength={1000} autoComplete="off"
                        onChange={(e) => updateRow(r, { remarks: e.target.value })} onKeyDown={cellKeys(r, 'remarks')} className={cell} />
                    </td>
                    {!readOnly && (
                      <td className="border-b border-line text-center">
                        <button type="button" onClick={() => removeRow(r)} aria-label={`Remove row ${r + 1}`} className="rounded-md p-1.5 text-subtle transition-colors hover:bg-bounced-soft hover:text-bounced">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
          {!readOnly ? (
            <div className="flex gap-2">
              <button type="button" onClick={() => addRows(1)} className={btnSmall}><Plus className="h-3.5 w-3.5" /> Add row</button>
              <button type="button" onClick={() => addRows(10)} className={btnSmall}><Plus className="h-3.5 w-3.5" /> Add 10 rows</button>
            </div>
          ) : <span />}
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <div className="flex gap-2"><dt className="text-muted">Cash</dt><dd className="font-medium tabular-nums text-fg">{formatNumber(totals.cash)}</dd></div>
            <div className="flex gap-2"><dt className="text-muted">Cheque</dt><dd className="font-medium tabular-nums text-fg">{formatNumber(totals.cheque)}</dd></div>
            <div className="flex gap-2"><dt className="text-muted">Total</dt><dd className="font-semibold tabular-nums text-brand">{formatNumber(totals.cash + totals.cheque)}</dd></div>
          </dl>
        </div>
      </section>

      {result && (
        <div role="alert" className={cn(result.ok ? alertSuccess : alertError, 'flex items-start gap-2.5 whitespace-pre-line')}>
          {result.ok ? <Check className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          {result.text}
        </div>
      )}

      {!readOnly && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <button type="button" onClick={save} disabled={pending} className={cn(btnPrimary, 'min-w-44')}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {pending ? 'Saving…' : 'Save Collection'}
          </button>
          {collection && canDelete && (
            <ConfirmButton
              action={() => deleteCollection(collection.id)}
              confirm={`Delete collection ${collection.reference_number} and all its invoices? This cannot be undone.`}
              redirectTo="/collections"
              className={cn(btnSecondary, 'text-bounced hover:border-bounced/40')}
            >
              <Trash2 className="h-4 w-4" /> Delete
            </ConfirmButton>
          )}
        </div>
      )}
    </div>
  );
}
