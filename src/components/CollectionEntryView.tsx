'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  FolderOpen,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api-client';
import {
  applyFillHandle,
  calculateCreditDays,
  canCreateBatchForCollector,
  canEditBatch,
  formatAmount,
  formatDisplayDate,
  isOverdueCreditDays,
  roundMoney,
} from '@/lib/domain';
import type {
  CollectionBatch,
  CollectionGridRow,
  Collector,
  Customer,
  FillableColumn,
  PaymentType,
  SessionUser,
} from '@/lib/types';

interface CollectionEntryViewProps {
  token: string;
  user: SessionUser;
  customers: Customer[];
  collectors: Collector[];
  initialCollectorId?: string | null;
  onDataChanged: () => void;
}

interface BatchesApiResponse {
  batches: CollectionBatch[];
}

interface ActiveFillDrag {
  sourceRow: number;
  column: FillableColumn;
  hoverRow: number;
}

const FILLABLE_COLUMN_LABELS: Record<FillableColumn, string> = {
  customerName: 'Customer Name',
  invoiceNumber: 'Invoice Number',
  invoiceDate: 'Invoice Date',
  amount: 'Amount',
  paymentType: 'Payment Type',
  chequeNumber: 'Cheque Number',
  paymentDate: 'Payment Date',
};

function makeEmptyRow(index: number, defaultDate: string): CollectionGridRow {
  return {
    id: `draft-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    customerId: null,
    customerName: '',
    invoiceNumber: '',
    invoiceDate: '',
    amount: '',
    paymentType: 'Cash',
    chequeNumber: '',
    paymentDate: defaultDate,
    creditDays: null,
    remarks: '',
  };
}

function todayIso(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

interface EntryDraft {
  collectionDate: string;
  referenceNumber: string;
  collectorId: string;
  rows: CollectionGridRow[];
}

function generateReferenceNumber(dateStr: string): string {
  const compact = dateStr.replace(/-/g, '');
  const suffix = String(Math.floor(10 + Math.random() * 89));
  return `COL-${compact}-${suffix}`;
}

export function CollectionEntryView({
  token,
  user,
  customers,
  collectors,
  initialCollectorId,
  onDataChanged,
}: CollectionEntryViewProps) {
  const defaultDate = todayIso();
  const draftKey = `ledgerflow:entry-draft:${user.role}:${user.collectorId ?? 'all'}`;
  const draftReadyRef = useRef(false);
  const defaultCollectorId =
    user.role === 'collector' && user.collectorId
      ? user.collectorId
      : initialCollectorId || collectors[0]?.id || '';

  const [editingBatchId, setEditingBatchId] = useState<string | null>(null);
  const [collectionDate, setCollectionDate] = useState<string>(defaultDate);
  const [referenceNumber, setReferenceNumber] = useState<string>(() =>
    generateReferenceNumber(defaultDate)
  );
  const [collectorId, setCollectorId] = useState<string>(defaultCollectorId);
  const [rows, setRows] = useState<CollectionGridRow[]>(() => [
    makeEmptyRow(1, defaultDate),
    makeEmptyRow(2, defaultDate),
    makeEmptyRow(3, defaultDate),
  ]);
  const [dirty, setDirty] = useState<boolean>(false);
  const [activeCell, setActiveCell] = useState<{
    row: number;
    column: FillableColumn;
  } | null>(null);
  const [fillMode, setFillMode] = useState<'copy' | 'series'>('copy');
  const [dragState, setDragState] = useState<ActiveFillDrag | null>(null);
  const [autocompleteRow, setAutocompleteRow] = useState<number | null>(null);
  const [autocompleteHighlight, setAutocompleteHighlight] = useState<number>(0);

  const [batches, setBatches] = useState<CollectionBatch[]>([]);
  const [historyCollectorFilter, setHistoryCollectorFilter] = useState<string>(
    user.role === 'collector' && user.collectorId ? user.collectorId : 'all'
  );
  const [loadingBatches, setLoadingBatches] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const dragStateRef = useRef<ActiveFillDrag | null>(null);
  dragStateRef.current = dragState;

  useEffect(() => {
    if (initialCollectorId && user.role === 'admin') {
      setCollectorId(initialCollectorId);
      setHistoryCollectorFilter(initialCollectorId);
    }
  }, [initialCollectorId, user.role]);

  useEffect(() => {
    if (user.role === 'collector' && user.collectorId) {
      setCollectorId(user.collectorId);
      setHistoryCollectorFilter(user.collectorId);
    }
  }, [user.role, user.collectorId]);

  const fetchBatches = useCallback(async () => {
    setLoadingBatches(true);
    try {
      const qs =
        historyCollectorFilter && historyCollectorFilter !== 'all'
          ? `?collectorId=${encodeURIComponent(historyCollectorFilter)}`
          : '';
      const res = await apiFetch<BatchesApiResponse>(`/api/collections${qs}`, {
        token,
      });
      setBatches(res.batches);
    } catch {
      // handled gracefully
    } finally {
      setLoadingBatches(false);
    }
  }, [token, historyCollectorFilter]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  // Restore an unsaved new-sheet draft (e.g. after switching tabs or a refresh)
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (raw) {
        const draft = JSON.parse(raw) as EntryDraft;
        if (draft && Array.isArray(draft.rows) && draft.rows.length > 0) {
          setCollectionDate(draft.collectionDate);
          setReferenceNumber(draft.referenceNumber);
          if (user.role !== 'collector') setCollectorId(draft.collectorId);
          setRows(draft.rows);
          setDirty(true);
          setNotice('Restored your unsaved collection sheet draft.');
        }
      }
    } catch {
      // storage unavailable or corrupt draft: start fresh
    }
    draftReadyRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  // Auto-save the draft locally so entered rows are never lost accidentally
  useEffect(() => {
    if (!draftReadyRef.current || editingBatchId) return;
    try {
      if (dirty) {
        const draft: EntryDraft = {
          collectionDate,
          referenceNumber,
          collectorId,
          rows,
        };
        window.localStorage.setItem(draftKey, JSON.stringify(draft));
      } else {
        window.localStorage.removeItem(draftKey);
      }
    } catch {
      // ignore storage errors
    }
  }, [dirty, editingBatchId, collectionDate, referenceNumber, collectorId, rows, draftKey]);

  // Warn browser before unload if unsaved changes exist
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const currentBatchObj = useMemo(
    () =>
      editingBatchId
        ? batches.find((b) => b.id === editingBatchId) || null
        : null,
    [batches, editingBatchId]
  );

  const isReadOnly = useMemo(() => {
    if (editingBatchId) {
      return !canEditBatch(user, {
        collectorId: currentBatchObj?.collectorId || collectorId,
      });
    }
    return !canCreateBatchForCollector(user, collectorId);
  }, [editingBatchId, currentBatchObj, collectorId, user]);

  // Commit Fill Handle Drag on global pointerup
  useEffect(() => {
    function handlePointerUp() {
      const current = dragStateRef.current;
      if (!current) return;
      const start = Math.min(current.sourceRow, current.hoverRow);
      const end = Math.max(current.sourceRow, current.hoverRow);
      const targets: number[] = [];
      for (let i = start; i <= end; i += 1) {
        if (i !== current.sourceRow) targets.push(i);
      }
      if (targets.length > 0) {
        setRows((prev) =>
          applyFillHandle(
            prev,
            current.sourceRow,
            targets,
            current.column,
            fillMode
          )
        );
        setDirty(true);
        setNotice(
          `Filled ${FILLABLE_COLUMN_LABELS[current.column]} across ${targets.length} row(s).`
        );
      }
      setDragState(null);
    }

    window.addEventListener('pointerup', handlePointerUp);
    return () => window.removeEventListener('pointerup', handlePointerUp);
  }, [fillMode]);

  function updateRowField(
    rowIndex: number,
    updater: (row: CollectionGridRow) => CollectionGridRow
  ) {
    if (isReadOnly) return;
    setRows((prev) =>
      prev.map((row, idx) => (idx === rowIndex ? updater(row) : row))
    );
    setDirty(true);
  }

  function handleAddRow(count = 1) {
    if (isReadOnly) return;
    setRows((prev) => [
      ...prev,
      ...Array.from({ length: count }, (_, i) =>
        makeEmptyRow(prev.length + i + 1, collectionDate)
      ),
    ]);
    setDirty(true);
  }

  function handleRemoveRow(rowIndex: number) {
    if (isReadOnly) return;
    setRows((prev) => {
      if (prev.length <= 1) return [makeEmptyRow(1, collectionDate)];
      return prev.filter((_, idx) => idx !== rowIndex);
    });
    setDirty(true);
  }

  function handleFillDownFromCell(
    sourceRow: number,
    column: FillableColumn,
    mode: 'copy' | 'series' = fillMode
  ) {
    if (isReadOnly) return;
    const targets: number[] = [];
    for (let i = sourceRow + 1; i < rows.length; i += 1) {
      targets.push(i);
    }
    if (targets.length === 0) {
      setNotice('Add more rows below to fill down values.');
      return;
    }
    setRows((prev) => applyFillHandle(prev, sourceRow, targets, column, mode));
    setDirty(true);
    setNotice(
      `Filled ${FILLABLE_COLUMN_LABELS[column]} down to ${targets.length} row(s)${
        mode === 'series' ? ' (sequential series)' : ''
      }.`
    );
  }

  function guardUnsaved(action: () => void) {
    if (dirty && !isReadOnly) {
      setPendingAction(() => action);
    } else {
      action();
    }
  }

  function startNewSheet() {
    guardUnsaved(() => {
      setEditingBatchId(null);
      setCollectionDate(defaultDate);
      setReferenceNumber(generateReferenceNumber(defaultDate));
      if (user.role === 'collector' && user.collectorId) {
        setCollectorId(user.collectorId);
      } else if (collectors[0]) {
        setCollectorId(collectors[0].id);
      }
      setRows([
        makeEmptyRow(1, defaultDate),
        makeEmptyRow(2, defaultDate),
        makeEmptyRow(3, defaultDate),
      ]);
      setDirty(false);
      setValidationErrors([]);
      setNotice('Started a new blank collection sheet.');
    });
  }

  function reopenBatch(batch: CollectionBatch) {
    guardUnsaved(() => {
      setEditingBatchId(batch.id);
      setCollectionDate(batch.collectionDate);
      setReferenceNumber(batch.referenceNumber);
      setCollectorId(batch.collectorId);
      setRows(
        batch.items.map((item) => ({
          id: item.id,
          customerId: item.customerId,
          customerName: item.customerName,
          invoiceNumber: item.invoiceNumber,
          invoiceDate: item.invoiceDate,
          amount: String(item.amount),
          paymentType: item.paymentType,
          chequeNumber: item.chequeNumber,
          paymentDate: item.paymentDate,
          creditDays:
            item.creditDays ??
            calculateCreditDays(item.invoiceDate, item.paymentDate),
          remarks: item.remarks,
        }))
      );
      setDirty(false);
      setValidationErrors([]);
      setNotice(
        `Reopened batch ${batch.referenceNumber} (${batch.collectorName}).`
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  async function handleSaveBatch(e: React.FormEvent) {
    e.preventDefault();
    if (isReadOnly) return;
    setValidationErrors([]);
    setNotice(null);

    // Filter out completely blank trailing rows so users can keep extra scratch rows
    const populatedRows = rows.filter(
      (r) =>
        r.customerName.trim() ||
        r.invoiceNumber.trim() ||
        r.amount.trim() ||
        r.invoiceDate.trim() ||
        r.chequeNumber.trim() ||
        r.remarks.trim()
    );

    if (populatedRows.length === 0) {
      setValidationErrors([
        'Enter at least one invoice collection row before saving.',
      ]);
      return;
    }

    const payload = {
      collectionDate,
      referenceNumber: referenceNumber.trim(),
      collectorId,
      items: populatedRows.map((r) => ({
        id: r.id.startsWith('draft-') ? undefined : r.id,
        customerId: r.customerId,
        customerName: r.customerName.trim(),
        invoiceNumber: r.invoiceNumber.trim(),
        invoiceDate: r.invoiceDate.trim(),
        amount: Number(r.amount),
        paymentType: r.paymentType,
        chequeNumber: r.paymentType === 'Cheque' ? r.chequeNumber.trim() : '',
        paymentDate: r.paymentDate.trim(),
        remarks: r.remarks.trim(),
      })),
    };

    setSaving(true);
    try {
      let saved: CollectionBatch;
      if (editingBatchId) {
        const res = await apiFetch<{ batch: CollectionBatch }>(
          `/api/collections/${editingBatchId}`,
          { method: 'PUT', token, body: payload }
        );
        saved = res.batch;
        setNotice(
          `Updated collection batch ${saved.referenceNumber} (${saved.items.length} invoice records saved).`
        );
      } else {
        const res = await apiFetch<{ batch: CollectionBatch }>(
          '/api/collections',
          { method: 'POST', token, body: payload }
        );
        saved = res.batch;
        setEditingBatchId(saved.id);
        setNotice(
          `Saved new collection batch ${saved.referenceNumber} (${saved.items.length} invoice records).`
        );
      }
      setRows(
        saved.items.map((item) => ({
          id: item.id,
          customerId: item.customerId,
          customerName: item.customerName,
          invoiceNumber: item.invoiceNumber,
          invoiceDate: item.invoiceDate,
          amount: String(item.amount),
          paymentType: item.paymentType,
          chequeNumber: item.chequeNumber,
          paymentDate: item.paymentDate,
          creditDays: item.creditDays,
          remarks: item.remarks,
        }))
      );
      setDirty(false);
      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        // ignore storage errors
      }
      fetchBatches();
      onDataChanged();
    } catch (err) {
      if (err instanceof ApiError) {
        setValidationErrors(
          err.details && err.details.length > 0 ? err.details : [err.message]
        );
      } else {
        setValidationErrors(['Unable to save collection batch.']);
      }
    } finally {
      setSaving(false);
    }
  }

  const sheetTotals = useMemo(() => {
    let cash = 0;
    let cheque = 0;
    for (const r of rows) {
      const amt = Number(r.amount);
      if (!Number.isFinite(amt) || amt <= 0) continue;
      if (r.paymentType === 'Cash') cash += amt;
      else cheque += amt;
    }
    return {
      cash: roundMoney(cash),
      cheque: roundMoney(cheque),
      total: roundMoney(cash + cheque),
    };
  }, [rows]);

  function getCustomerSuggestions(query: string): Customer[] {
    const q = query.trim().toLowerCase();
    const activeCustomers = customers.filter((c) => c.status === 'Active');
    if (!q) return activeCustomers.slice(0, 8);
    return activeCustomers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }

  function isCellInDragRange(rowIndex: number, column: FillableColumn): boolean {
    if (!dragState || dragState.column !== column) return false;
    const min = Math.min(dragState.sourceRow, dragState.hoverRow);
    const max = Math.max(dragState.sourceRow, dragState.hoverRow);
    return rowIndex >= min && rowIndex <= max;
  }

  function renderFillHandle(rowIndex: number, column: FillableColumn) {
    if (isReadOnly) return null;
    return (
      <button
        type="button"
        tabIndex={-1}
        aria-label={`Fill handle for row ${rowIndex + 1} ${FILLABLE_COLUMN_LABELS[column]}`}
        title="Drag down to fill rows, or double-click to fill to bottom"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragState({
            sourceRow: rowIndex,
            column,
            hoverRow: rowIndex,
          });
        }}
        onDoubleClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          handleFillDownFromCell(rowIndex, column, fillMode);
        }}
        className="absolute right-0 bottom-0 w-2.5 h-2.5 bg-blue-700 border border-white cursor-crosshair opacity-0 group-hover/cell:opacity-100 group-focus-within/cell:opacity-100 transition-opacity z-10"
      />
    );
  }

  return (
    <div className="space-y-8">
      {/* Top Heading */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Cash Collection Entry
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Select collection header details, enter multiple invoices with
            autocomplete and Excel-like Fill Handle, and save directly to the
            central ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={startNewSheet}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>New Sheet</span>
          </button>
          {!isReadOnly && (
            <button
              type="button"
              onClick={() => handleAddRow(1)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Row</span>
            </button>
          )}
        </div>
      </div>

      {/* Notifications & Errors */}
      {notice && (
        <div
          role="status"
          className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss message"
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {validationErrors.length > 0 && (
        <div
          role="alert"
          className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-900"
        >
          <p className="font-semibold">
            Please correct the following before saving:
          </p>
          <ul className="mt-1.5 list-disc list-inside space-y-0.5 text-xs">
            {validationErrors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {isReadOnly && (
        <div className="px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Read-only view: your current access role ({user.role}) does not
            permit editing this cash collector&apos;s batch.
          </span>
        </div>
      )}

      {/* Collection Sheet Form */}
      <form
        onSubmit={handleSaveBatch}
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
        noValidate
      >
        {/* Collection Header Fields (Section 2) */}
        <div className="p-5 border-b border-slate-200 bg-slate-50/70">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="text-xs text-slate-600">
              <span className="font-semibold text-slate-900">
                {editingBatchId
                  ? `Editing Saved Batch · ${referenceNumber}`
                  : 'New Collection Batch'}
              </span>
              {dirty && !isReadOnly && (
                <>
                  <span className="mx-2 text-slate-300">·</span>
                  <span className="text-amber-700 font-medium">
                    Unsaved changes
                  </span>
                </>
              )}
            </div>
            <div className="text-xs text-slate-500">
              Credit Days = Payment / Cheque Date &minus; Invoice Date · Over 80
              days highlighted
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="hdr-collection-date"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Collection Date *
              </label>
              <input
                id="hdr-collection-date"
                type="date"
                required
                disabled={isReadOnly}
                value={collectionDate}
                onChange={(e) => {
                  setCollectionDate(e.target.value);
                  setDirty(true);
                }}
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="hdr-reference-no"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Reference Number *
              </label>
              <input
                id="hdr-reference-no"
                type="text"
                required
                disabled={isReadOnly}
                value={referenceNumber}
                onChange={(e) => {
                  setReferenceNumber(e.target.value);
                  setDirty(true);
                }}
                placeholder="e.g. COL-2026-1121-A"
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="hdr-collector"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Cash Collector Name *
              </label>
              <select
                id="hdr-collector"
                required
                disabled={isReadOnly || user.role === 'collector'}
                value={collectorId}
                onChange={(e) => {
                  setCollectorId(e.target.value);
                  setDirty(true);
                }}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">Select Cash Collector</option>
                {collectors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Excel-like Fill Handle Toolbar */}
        {!isReadOnly && (
          <div className="px-5 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-slate-600">
              <span className="font-semibold text-slate-800">
                Fill Handle:
              </span>
              <span>
                Drag the blue corner square on columns 2&ndash;8 down across
                rows, or select a cell and click Fill Down.
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="fill-mode-select" className="text-slate-600">
                Mode:
              </label>
              <select
                id="fill-mode-select"
                value={fillMode}
                onChange={(e) =>
                  setFillMode(e.target.value === 'series' ? 'series' : 'copy')
                }
                className="h-7 px-2 text-xs bg-white border border-slate-300 rounded text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                <option value="copy">Repeat Exact Value</option>
                <option value="series">Sequential Series (+1 for Inv/Chq)</option>
              </select>

              <button
                type="button"
                disabled={!activeCell}
                onClick={() =>
                  activeCell &&
                  handleFillDownFromCell(
                    activeCell.row,
                    activeCell.column,
                    fillMode
                  )
                }
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded bg-blue-50 border border-blue-200 text-blue-800 font-medium hover:bg-blue-100 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
                <span>
                  {activeCell
                    ? `Fill Down Row ${activeCell.row + 1} (${FILLABLE_COLUMN_LABELS[activeCell.column]})`
                    : 'Select a Cell to Fill Down'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* EXACT 10-COLUMN DATA ENTRY GRID (Section 3) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1260px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-900 text-white text-[11px] font-semibold">
                <th className="py-2.5 px-2.5 w-14 text-center border-r border-slate-700">
                  1. No. of Counts
                </th>
                <th className="py-2.5 px-3 w-60 border-r border-slate-700">
                  2. Customer Name
                </th>
                <th className="py-2.5 px-3 w-36 border-r border-slate-700">
                  3. Invoice Number
                </th>
                <th className="py-2.5 px-3 w-36 border-r border-slate-700">
                  4. Invoice Date
                </th>
                <th className="py-2.5 px-3 w-32 text-right border-r border-slate-700">
                  5. Amount
                </th>
                <th className="py-2.5 px-3 w-28 border-r border-slate-700">
                  6. Payment Type
                </th>
                <th className="py-2.5 px-3 w-36 border-r border-slate-700">
                  7. Cheque Number
                </th>
                <th className="py-2.5 px-3 w-36 border-r border-slate-700">
                  8. Payment Date
                </th>
                <th className="py-2.5 px-3 w-28 text-right border-r border-slate-700">
                  9. Credit Days
                </th>
                <th className="py-2.5 px-3 min-w-[160px]">10. Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {rows.map((row, rowIndex) => {
                const overdue = isOverdueCreditDays(row.creditDays);
                const suggestions =
                  autocompleteRow === rowIndex
                    ? getCustomerSuggestions(row.customerName)
                    : [];

                return (
                  <tr
                    key={row.id}
                    className="bg-white hover:bg-slate-50/60"
                    onPointerEnter={() => {
                      if (dragState) {
                        setDragState((prev) =>
                          prev ? { ...prev, hoverRow: rowIndex } : null
                        );
                      }
                    }}
                  >
                    {/* 1. No. of Counts */}
                    <td className="px-2 py-1.5 text-center font-mono tabular-nums text-slate-500 border-r border-slate-200 bg-slate-50/70">
                      {rowIndex + 1}
                    </td>

                    {/* 2. Customer Name (Autocomplete + Fill Handle) */}
                    <td
                      className={`relative group/cell p-0 border-r border-slate-200 ${
                        isCellInDragRange(rowIndex, 'customerName')
                          ? 'bg-blue-50 ring-2 ring-inset ring-blue-600'
                          : ''
                      }`}
                    >
                      <input
                        type="text"
                        disabled={isReadOnly}
                        aria-label={`Row ${rowIndex + 1} Customer Name`}
                        value={row.customerName}
                        placeholder="Type to search customer..."
                        autoComplete="off"
                        onFocus={() => {
                          setActiveCell({
                            row: rowIndex,
                            column: 'customerName',
                          });
                          setAutocompleteRow(rowIndex);
                          setAutocompleteHighlight(0);
                        }}
                        onBlur={() => {
                          setTimeout(() => {
                            setAutocompleteRow((cur) =>
                              cur === rowIndex ? null : cur
                            );
                          }, 160);
                        }}
                        onChange={(e) => {
                          const typed = e.target.value;
                          const exact = customers.find(
                            (c) =>
                              c.name.toLowerCase() ===
                              typed.trim().toLowerCase()
                          );
                          updateRowField(rowIndex, (r) => ({
                            ...r,
                            customerName: typed,
                            customerId: exact ? exact.id : null,
                          }));
                          setAutocompleteRow(rowIndex);
                          setAutocompleteHighlight(0);
                        }}
                        onKeyDown={(e) => {
                          if (autocompleteRow !== rowIndex) return;
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            setAutocompleteHighlight((h) =>
                              suggestions.length > 0
                                ? (h + 1) % suggestions.length
                                : 0
                            );
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            setAutocompleteHighlight((h) =>
                              suggestions.length > 0
                                ? (h - 1 + suggestions.length) %
                                  suggestions.length
                                : 0
                            );
                          } else if (e.key === 'Enter' && suggestions.length > 0) {
                            e.preventDefault();
                            const chosen =
                              suggestions[autocompleteHighlight] ||
                              suggestions[0];
                            if (chosen) {
                              updateRowField(rowIndex, (r) => ({
                                ...r,
                                customerId: chosen.id,
                                customerName: chosen.name,
                              }));
                              setAutocompleteRow(null);
                            }
                          } else if (e.key === 'Escape') {
                            setAutocompleteRow(null);
                          }
                        }}
                        className="w-full h-9 px-2.5 bg-transparent text-slate-900 focus:outline-none focus:bg-blue-50/40 disabled:text-slate-600"
                      />

                      {autocompleteRow === rowIndex &&
                        !isReadOnly &&
                        suggestions.length > 0 && (
                          <div
                            role="listbox"
                            aria-label={`Customer suggestions for row ${rowIndex + 1}`}
                            className="absolute left-0 top-full mt-0.5 w-72 max-h-52 overflow-y-auto bg-white border border-slate-300 rounded-lg shadow-lg z-30"
                          >
                            {suggestions.map((cust, sIdx) => (
                              <button
                                key={cust.id}
                                type="button"
                                role="option"
                                aria-selected={sIdx === autocompleteHighlight}
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  updateRowField(rowIndex, (r) => ({
                                    ...r,
                                    customerId: cust.id,
                                    customerName: cust.name,
                                  }));
                                  setAutocompleteRow(null);
                                }}
                                className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                                  sIdx === autocompleteHighlight
                                    ? 'bg-blue-50 text-blue-900'
                                    : 'text-slate-800 hover:bg-slate-50'
                                }`}
                              >
                                <span className="font-medium truncate">
                                  {cust.name}
                                </span>
                                <span className="font-mono text-[11px] text-slate-500 shrink-0">
                                  {cust.code}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      {renderFillHandle(rowIndex, 'customerName')}
                    </td>

                    {/* 3. Invoice Number (Fill Handle) */}
                    <td
                      className={`relative group/cell p-0 border-r border-slate-200 ${
                        isCellInDragRange(rowIndex, 'invoiceNumber')
                          ? 'bg-blue-50 ring-2 ring-inset ring-blue-600'
                          : ''
                      }`}
                    >
                      <input
                        type="text"
                        disabled={isReadOnly}
                        aria-label={`Row ${rowIndex + 1} Invoice Number`}
                        value={row.invoiceNumber}
                        placeholder="INV-2026-0001"
                        onFocus={() =>
                          setActiveCell({
                            row: rowIndex,
                            column: 'invoiceNumber',
                          })
                        }
                        onChange={(e) =>
                          updateRowField(rowIndex, (r) => ({
                            ...r,
                            invoiceNumber: e.target.value,
                          }))
                        }
                        className="w-full h-9 px-2.5 font-mono bg-transparent text-slate-900 focus:outline-none focus:bg-blue-50/40 disabled:text-slate-600"
                      />
                      {renderFillHandle(rowIndex, 'invoiceNumber')}
                    </td>

                    {/* 4. Invoice Date (Fill Handle) */}
                    <td
                      className={`relative group/cell p-0 border-r border-slate-200 ${
                        isCellInDragRange(rowIndex, 'invoiceDate')
                          ? 'bg-blue-50 ring-2 ring-inset ring-blue-600'
                          : ''
                      }`}
                    >
                      <input
                        type="date"
                        disabled={isReadOnly}
                        aria-label={`Row ${rowIndex + 1} Invoice Date`}
                        value={row.invoiceDate}
                        onFocus={() =>
                          setActiveCell({
                            row: rowIndex,
                            column: 'invoiceDate',
                          })
                        }
                        onChange={(e) => {
                          const invDate = e.target.value;
                          updateRowField(rowIndex, (r) => ({
                            ...r,
                            invoiceDate: invDate,
                            creditDays: calculateCreditDays(
                              invDate,
                              r.paymentDate
                            ),
                          }));
                        }}
                        className="w-full h-9 px-2 font-mono bg-transparent text-slate-900 focus:outline-none focus:bg-blue-50/40 disabled:text-slate-600"
                      />
                      {renderFillHandle(rowIndex, 'invoiceDate')}
                    </td>

                    {/* 5. Amount (Fill Handle) */}
                    <td
                      className={`relative group/cell p-0 border-r border-slate-200 ${
                        isCellInDragRange(rowIndex, 'amount')
                          ? 'bg-blue-50 ring-2 ring-inset ring-blue-600'
                          : ''
                      }`}
                    >
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        disabled={isReadOnly}
                        aria-label={`Row ${rowIndex + 1} Amount`}
                        value={row.amount}
                        placeholder="0.00"
                        onFocus={() =>
                          setActiveCell({ row: rowIndex, column: 'amount' })
                        }
                        onChange={(e) =>
                          updateRowField(rowIndex, (r) => ({
                            ...r,
                            amount: e.target.value,
                          }))
                        }
                        className="w-full h-9 px-2.5 text-right font-mono tabular-nums bg-transparent text-slate-900 focus:outline-none focus:bg-blue-50/40 disabled:text-slate-600"
                      />
                      {renderFillHandle(rowIndex, 'amount')}
                    </td>

                    {/* 6. Payment Type (Fill Handle) */}
                    <td
                      className={`relative group/cell p-0 border-r border-slate-200 ${
                        isCellInDragRange(rowIndex, 'paymentType')
                          ? 'bg-blue-50 ring-2 ring-inset ring-blue-600'
                          : ''
                      }`}
                    >
                      <select
                        disabled={isReadOnly}
                        aria-label={`Row ${rowIndex + 1} Payment Type`}
                        value={row.paymentType}
                        onFocus={() =>
                          setActiveCell({
                            row: rowIndex,
                            column: 'paymentType',
                          })
                        }
                        onChange={(e) => {
                          const nextType = e.target.value as PaymentType;
                          updateRowField(rowIndex, (r) => ({
                            ...r,
                            paymentType: nextType,
                            chequeNumber:
                              nextType === 'Cash' ? '' : r.chequeNumber,
                          }));
                        }}
                        className={`w-full h-9 px-2 bg-transparent font-medium focus:outline-none focus:bg-blue-50/40 disabled:text-slate-600 ${
                          row.paymentType === 'Cash'
                            ? 'text-emerald-700'
                            : 'text-blue-700'
                        }`}
                      >
                        <option value="Cash">Cash</option>
                        <option value="Cheque">Cheque</option>
                      </select>
                      {renderFillHandle(rowIndex, 'paymentType')}
                    </td>

                    {/* 7. Cheque Number (Fill Handle) */}
                    <td
                      className={`relative group/cell p-0 border-r border-slate-200 ${
                        isCellInDragRange(rowIndex, 'chequeNumber')
                          ? 'bg-blue-50 ring-2 ring-inset ring-blue-600'
                          : ''
                      }`}
                    >
                      <input
                        type="text"
                        disabled={isReadOnly || row.paymentType !== 'Cheque'}
                        aria-label={`Row ${rowIndex + 1} Cheque Number`}
                        value={row.chequeNumber}
                        placeholder={
                          row.paymentType === 'Cheque'
                            ? 'CHQ-000000'
                            : 'N/A (Cash)'
                        }
                        onFocus={() =>
                          setActiveCell({
                            row: rowIndex,
                            column: 'chequeNumber',
                          })
                        }
                        onChange={(e) =>
                          updateRowField(rowIndex, (r) => ({
                            ...r,
                            chequeNumber: e.target.value,
                          }))
                        }
                        className="w-full h-9 px-2.5 font-mono bg-transparent text-slate-900 focus:outline-none focus:bg-blue-50/40 disabled:bg-slate-50 disabled:text-slate-400"
                      />
                      {row.paymentType === 'Cheque' &&
                        renderFillHandle(rowIndex, 'chequeNumber')}
                    </td>

                    {/* 8. Payment Date (Fill Handle) */}
                    <td
                      className={`relative group/cell p-0 border-r border-slate-200 ${
                        isCellInDragRange(rowIndex, 'paymentDate')
                          ? 'bg-blue-50 ring-2 ring-inset ring-blue-600'
                          : ''
                      }`}
                    >
                      <input
                        type="date"
                        disabled={isReadOnly}
                        aria-label={`Row ${rowIndex + 1} Payment Date`}
                        value={row.paymentDate}
                        onFocus={() =>
                          setActiveCell({
                            row: rowIndex,
                            column: 'paymentDate',
                          })
                        }
                        onChange={(e) => {
                          const payDate = e.target.value;
                          updateRowField(rowIndex, (r) => ({
                            ...r,
                            paymentDate: payDate,
                            creditDays: calculateCreditDays(
                              r.invoiceDate,
                              payDate
                            ),
                          }));
                        }}
                        className="w-full h-9 px-2 font-mono bg-transparent text-slate-900 focus:outline-none focus:bg-blue-50/40 disabled:text-slate-600"
                      />
                      {renderFillHandle(rowIndex, 'paymentDate')}
                    </td>

                    {/* 9. Credit Days (Automatic; Bold & Highlighted if > 80 days) */}
                    <td
                      data-testid={`credit-days-row-${rowIndex + 1}`}
                      data-overdue={overdue ? 'true' : 'false'}
                      className={`px-2.5 py-1.5 text-right font-mono tabular-nums border-r border-slate-200 whitespace-nowrap ${
                        overdue
                          ? 'bg-red-100 text-red-800 font-bold'
                          : 'bg-slate-50/50 text-slate-700'
                      }`}
                    >
                      {row.creditDays !== null
                        ? overdue
                          ? `${row.creditDays} days (>80d)`
                          : `${row.creditDays} days`
                        : '—'}
                    </td>

                    {/* 10. Remarks + Remove Row */}
                    <td className="p-0">
                      <div className="flex items-center">
                        <input
                          type="text"
                          disabled={isReadOnly}
                          aria-label={`Row ${rowIndex + 1} Remarks`}
                          value={row.remarks}
                          placeholder="Remarks..."
                          onChange={(e) =>
                            updateRowField(rowIndex, (r) => ({
                              ...r,
                              remarks: e.target.value,
                            }))
                          }
                          className="flex-1 h-9 px-2.5 bg-transparent text-slate-900 focus:outline-none focus:bg-blue-50/40 disabled:text-slate-600"
                        />
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(rowIndex)}
                            aria-label={`Remove row ${rowIndex + 1}`}
                            className="p-2 text-slate-400 hover:text-red-700 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Sheet Totals & Save Bar */}
        <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6 text-sm">
            <div>
              <span className="text-xs text-slate-500 mr-2">Sheet Cash</span>
              <span className="font-mono tabular-nums font-semibold text-emerald-700">
                {formatAmount(sheetTotals.cash)}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 mr-2">Sheet Cheque</span>
              <span className="font-mono tabular-nums font-semibold text-blue-700">
                {formatAmount(sheetTotals.cheque)}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 mr-2">Batch Total</span>
              <span className="font-mono tabular-nums font-bold text-slate-900">
                {formatAmount(sheetTotals.total)}
              </span>
            </div>
          </div>

          {!isReadOnly && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleAddRow(3)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                +3 Rows
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>
                  {saving
                    ? 'Saving...'
                    : editingBatchId
                      ? 'Update Collection Batch'
                      : 'Save Collection Batch'}
                </span>
              </button>
            </div>
          )}
        </div>
      </form>

      {/* Saved Collection Batches (Reopen & Edit Facility) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Saved Collection Batches (Reopen &amp; Edit)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Each cash collector&apos;s submitted batches are stored centrally.
              Reopen any permitted record to review or update entries.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="history-collector-filter"
              className="text-xs font-medium text-slate-600 whitespace-nowrap"
            >
              Filter Collector
            </label>
            <select
              id="history-collector-filter"
              value={historyCollectorFilter}
              onChange={(e) => setHistoryCollectorFilter(e.target.value)}
              className="h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">All Cash Collectors</option>
              {collectors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Collection Date</th>
                <th className="py-3 px-4">Reference Number</th>
                <th className="py-3 px-4">Cash Collector</th>
                <th className="py-3 px-4 text-right">Cash</th>
                <th className="py-3 px-4 text-right">Cheque</th>
                <th className="py-3 px-4 text-right">Batch Total</th>
                <th className="py-3 px-4">Last Updated By</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loadingBatches ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-8 px-4 text-center text-slate-500"
                  >
                    Loading saved batches...
                  </td>
                </tr>
              ) : batches.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-8 px-4 text-center text-slate-500"
                  >
                    No collection batches found for this filter.
                  </td>
                </tr>
              ) : (
                batches.map((batch) => {
                  let cash = 0;
                  let cheque = 0;
                  for (const item of batch.items) {
                    if (item.paymentType === 'Cash') cash += item.amount;
                    else cheque += item.amount;
                  }
                  const editable = canEditBatch(user, batch);
                  const isActive = editingBatchId === batch.id;

                  return (
                    <tr
                      key={batch.id}
                      className={
                        isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }
                    >
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {formatDisplayDate(batch.collectionDate)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                        {batch.referenceNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-800 whitespace-nowrap">
                        {batch.collectorName}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-emerald-700 whitespace-nowrap">
                        {formatAmount(cash)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-blue-700 whitespace-nowrap">
                        {formatAmount(cheque)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatAmount(cash + cheque)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {batch.updatedBy}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => reopenBatch(batch)}
                          aria-label={`${editable ? 'Reopen and edit' : 'View'} batch ${batch.referenceNumber}`}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                            editable
                              ? 'text-blue-700 hover:bg-blue-50'
                              : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>{editable ? 'Reopen & Edit' : 'View Only'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Unsaved Changes Confirmation Modal */}
      {pendingAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl">
            <h3
              id="unsaved-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Discard Unsaved Changes?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              You have unsaved edits in the current collection sheet. Switching
              now will discard those changes.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = pendingAction;
                  setPendingAction(null);
                  fn();
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
              >
                Discard &amp; Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
