'use client';

import React, { useState } from 'react';
import { Pencil, Plus, ClipboardList, FileBarChart2, X } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api-client';
import { canManageMasterData } from '@/lib/domain';
import type {
  Collector,
  CollectorPeriodMode,
  EntityStatus,
  SessionUser,
} from '@/lib/types';

interface CollectorManagementViewProps {
  token: string;
  user: SessionUser;
  collectors: Collector[];
  onRefresh: () => void;
  onOpenCollectorEntry: (collectorId: string) => void;
  onOpenCollectorReport: (
    collectorId: string,
    mode: CollectorPeriodMode
  ) => void;
}

interface CollectorFormState {
  id: string | null;
  code: string;
  name: string;
  phone: string;
  email: string;
  territory: string;
  status: EntityStatus;
}

const EMPTY_FORM: CollectorFormState = {
  id: null,
  code: '',
  name: '',
  phone: '',
  email: '',
  territory: '',
  status: 'Active',
};

export function CollectorManagementView({
  token,
  user,
  collectors,
  onRefresh,
  onOpenCollectorEntry,
  onOpenCollectorReport,
}: CollectorManagementViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<CollectorFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canEdit = canManageMasterData(user);

  function openAddModal() {
    setForm(EMPTY_FORM);
    setError(null);
    setModalOpen(true);
  }

  function openEditModal(collector: Collector) {
    setForm({
      id: collector.id,
      code: collector.code,
      name: collector.name,
      phone: collector.phone,
      email: collector.email,
      territory: collector.territory,
      status: collector.status,
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) {
      setError('Cash Collector Name is required.');
      return;
    }

    setSaving(true);
    try {
      if (form.id) {
        await apiFetch(`/api/collectors/${form.id}`, {
          method: 'PUT',
          token,
          body: form,
        });
        setNotice(`Updated cash collector "${form.name.trim()}".`);
      } else {
        await apiFetch('/api/collectors', {
          method: 'POST',
          token,
          body: form,
        });
        setNotice(`Added cash collector "${form.name.trim()}".`);
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Unable to save cash collector.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Cash Collector Management
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage cash collectors, launch individual collection-entry sheets,
            and open daily, monthly, or date-range collector reports.
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Cash Collector</span>
          </button>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center justify-between"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notification"
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Cash Collector Name</th>
                <th className="py-3 px-4">Assigned Territory</th>
                <th className="py-3 px-4">Phone &amp; Email</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Individual Reports</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {collectors.map((collector) => (
                <tr key={collector.id} className="hover:bg-slate-50">
                  <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                    {collector.code}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900">
                    {collector.name}
                  </td>
                  <td className="py-3.5 px-4 text-slate-700">
                    {collector.territory || '—'}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600">
                    <div className="font-mono tabular-nums">
                      {collector.phone || '—'}
                    </div>
                    <div className="text-slate-500">{collector.email}</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                    <span
                      className={
                        collector.status === 'Active'
                          ? 'text-emerald-700'
                          : 'text-slate-500'
                      }
                    >
                      {collector.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCollectorReport(collector.id, 'daily')
                        }
                        className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                      >
                        Daily
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCollectorReport(collector.id, 'monthly')
                        }
                        className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                      >
                        Monthly
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCollectorReport(collector.id, 'date-range')
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                      >
                        <FileBarChart2 className="w-3 h-3" />
                        <span>Date Range</span>
                      </button>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenCollectorEntry(collector.id)}
                        aria-label={`Open collection entry for ${collector.name}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                      >
                        <ClipboardList className="w-3.5 h-3.5" />
                        <span>Entry Sheet</span>
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openEditModal(collector)}
                          aria-label={`Edit ${collector.name}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Collector Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="collector-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2
                id="collector-modal-title"
                className="font-display text-lg font-semibold text-slate-900"
              >
                {form.id ? 'Edit Cash Collector' : 'Add Cash Collector'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
                >
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="col-name"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Cash Collector Name *
                  </label>
                  <input
                    id="col-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g., Ruwan Fernando"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="col-code"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Collector Code
                  </label>
                  <input
                    id="col-code"
                    type="text"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="Auto"
                    className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="col-phone"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Phone Number
                  </label>
                  <input
                    id="col-phone"
                    type="text"
                    value={form.phone}
                    onChange={(e) =>
                      setForm({ ...form, phone: e.target.value })
                    }
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="col-email"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Email Address
                  </label>
                  <input
                    id="col-email"
                    type="email"
                    value={form.email}
                    onChange={(e) =>
                      setForm({ ...form, email: e.target.value })
                    }
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="col-territory"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Assigned Territory / Route
                  </label>
                  <input
                    id="col-territory"
                    type="text"
                    value={form.territory}
                    onChange={(e) =>
                      setForm({ ...form, territory: e.target.value })
                    }
                    placeholder="e.g., Western Province"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="col-status"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Status
                  </label>
                  <select
                    id="col-status"
                    value={form.status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        status:
                          e.target.value === 'Inactive' ? 'Inactive' : 'Active',
                      })
                    }
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {saving
                    ? 'Saving...'
                    : form.id
                      ? 'Save Changes'
                      : 'Add Collector'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
