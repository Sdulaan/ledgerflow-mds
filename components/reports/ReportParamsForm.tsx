'use client';

import { useState } from 'react';
import { CalendarDays, CalendarRange, Sun } from 'lucide-react';
import Combobox from '@/components/Combobox';
import DateInput from '@/components/DateInput';
import { btnPrimary, cn, input } from '@/lib/ui';
import type { ReportDefinition, ReportParams } from '@/lib/reports/types';

interface Option {
  id: string;
  name: string;
}

interface ReportParamsFormProps {
  def: ReportDefinition;
  params: ReportParams;
  collectors: Option[];
  customers: Option[];
  months: { value: string; label: string }[];
  years: number[];
}

const labelClass = 'mb-1 block text-xs font-medium text-muted';
const field = cn(input, 'w-auto py-2');

// Plain GET form: the chosen options end up in the URL, so reports can be bookmarked.
export default function ReportParamsForm({ def, params, collectors, customers, months, years }: ReportParamsFormProps) {
  const has = (k: ReportDefinition['params'][number]) => def.params.includes(k);
  const [period, setPeriod] = useState(params.period ?? 'month');
  const [customerName, setCustomerName] = useState(customers.find((c) => c.id === params.customerId)?.name ?? '');
  const customerId = customers.find((c) => c.name.toLowerCase() === customerName.trim().toLowerCase())?.id ?? '';

  const monthSelect = (
    <div>
      <label htmlFor="r-month" className={labelClass}>Month</label>
      <select id="r-month" name="month" defaultValue={params.month} className={field}>
        {months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
      </select>
    </div>
  );
  const dateRange = (
    <>
      <div className="w-40">
        <label htmlFor="r-from" className={labelClass}>From</label>
        <DateInput id="r-from" name="from" defaultValue={params.from} required className="py-2" />
      </div>
      <div className="w-40">
        <label htmlFor="r-to" className={labelClass}>To</label>
        <DateInput id="r-to" name="to" defaultValue={params.to} required className="py-2" />
      </div>
    </>
  );
  const collectorSelect = (required: boolean) => (
    <div>
      <label htmlFor="r-collector" className={labelClass}>Cash collector</label>
      <select id="r-collector" name="collector" defaultValue={params.collectorId ?? ''} required={required} className={field}>
        <option value="">{required ? 'Select collector…' : 'All collectors'}</option>
        {collectors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </div>
  );
  const tab = (value: 'day' | 'month' | 'range', text: string, Icon: typeof Sun) => (
    <button
      type="button"
      onClick={() => setPeriod(value)}
      aria-pressed={period === value}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
        period === value ? 'bg-surface text-fg shadow-card' : 'text-muted hover:text-fg'
      )}
    >
      <Icon className="h-4 w-4" /> {text}
    </button>
  );

  return (
    <form className="flex flex-wrap items-end gap-3">
      {has('collectorPeriod') && (
        <>
          {collectorSelect(true)}
          <input type="hidden" name="period" value={period} />
          <div>
            <span className={labelClass}>Period</span>
            <div className="inline-flex rounded-lg bg-surface-2 p-1">
              {tab('day', 'Daily', Sun)}
              {tab('month', 'Monthly', CalendarDays)}
              {tab('range', 'Date range', CalendarRange)}
            </div>
          </div>
          {period === 'day' && (
            <div className="w-40">
              <label htmlFor="r-day" className={labelClass}>Date</label>
              <DateInput id="r-day" name="day" defaultValue={params.day ?? params.to} required className="py-2" />
            </div>
          )}
          {period === 'month' && monthSelect}
          {period === 'range' && dateRange}
        </>
      )}
      {has('month') && monthSelect}
      {has('year') && (
        <div>
          <label htmlFor="r-year" className={labelClass}>Year</label>
          <select id="r-year" name="year" defaultValue={params.year} className={field}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      )}
      {has('dateRange') && dateRange}
      {has('collector') && collectorSelect(false)}
      {has('customer') && (
        <div className="w-72">
          <label htmlFor="r-customer" className={labelClass}>Customer</label>
          <input type="hidden" name="customer" value={customerId} />
          <Combobox
            id="r-customer"
            value={customerName}
            onChange={setCustomerName}
            options={customers.map((c) => ({ value: c.name }))}
            placeholder="All customers"
          />
        </div>
      )}
      {has('invoice') && (
        <div>
          <label htmlFor="r-invoice" className={labelClass}>Invoice number</label>
          <input id="r-invoice" type="search" name="invoice" defaultValue={params.invoice ?? ''} className={cn(field, 'w-44')} />
        </div>
      )}
      {has('paymentType') && (
        <div>
          <label htmlFor="r-type" className={labelClass}>Payment type</label>
          <select id="r-type" name="type" defaultValue={params.paymentType ?? ''} className={field}>
            <option value="">Cash and cheque</option>
            <option value="CASH">Cash</option>
            <option value="CHEQUE">Cheque</option>
          </select>
        </div>
      )}
      <button type="submit" className={cn(btnPrimary, 'py-2')}>Run report</button>
    </form>
  );
}
