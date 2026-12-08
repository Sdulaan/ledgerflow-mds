'use client';

import { useRouter } from 'next/navigation';
import { AlertCircle, Check, Loader2 } from 'lucide-react';
import { saveCollector, saveCustomer } from '@/actions/masterActions';
import { useFormAction } from '@/components/useFormAction';
import { alertError, alertSuccess, btnPrimary, cn, input, label } from '@/lib/ui';
import type { Collector, Customer } from '@/types';

type Props =
  | { kind: 'customer'; record?: Customer }
  | { kind: 'collector'; record?: Collector };

/** Add / edit form for customers and cash collectors. */
export default function MasterForm(props: Props) {
  const router = useRouter();
  const { kind, record } = props;
  const base = kind === 'customer' ? '/customers' : '/collectors';
  const { state, pending, formRef, onSubmit } = useFormAction(async (prev, fd) => {
    const result = await (kind === 'customer' ? saveCustomer : saveCollector)(prev, fd);
    if (result.success) {
      if (record) router.refresh();
      else router.push(base);
    }
    return result;
  });

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-5">
      {record && <input type="hidden" name="id" value={record.id} />}

      {state.message && (
        <div role="alert" className={cn(state.success ? alertSuccess : alertError, 'flex items-center gap-2.5')}>
          {state.success ? <Check className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          {state.message}
        </div>
      )}

      <div>
        <label htmlFor="name" className={label}>{kind === 'customer' ? 'Customer name' : 'Collector name'} *</label>
        <input id="name" name="name" required defaultValue={record?.name ?? ''} className={input} autoFocus={!record} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact_number" className={label}>Contact number</label>
          <input id="contact_number" name="contact_number" type="tel" defaultValue={record?.contact_number ?? ''} className={input} />
        </div>
        {props.kind === 'customer' ? (
          <div>
            <label htmlFor="email" className={label}>Email address</label>
            <input id="email" name="email" type="email" defaultValue={props.record?.email ?? ''} className={input} />
          </div>
        ) : (
          <div>
            <label htmlFor="area" className={label}>Area / route</label>
            <input id="area" name="area" defaultValue={props.record?.area ?? ''} className={input} />
          </div>
        )}
      </div>
      {props.kind === 'customer' && (
        <div>
          <label htmlFor="address" className={label}>Address</label>
          <textarea id="address" name="address" rows={2} defaultValue={props.record?.address ?? ''} className={cn(input, 'resize-y')} />
        </div>
      )}
      <div>
        <label htmlFor="remarks" className={label}>Remarks</label>
        <textarea id="remarks" name="remarks" rows={2} defaultValue={record?.remarks ?? ''} className={cn(input, 'resize-y')} />
      </div>
      {record && (
        <div>
          <label htmlFor="is_active" className={label}>Status</label>
          <select id="is_active" name="is_active" defaultValue={record.is_active ? 'true' : 'false'} className={cn(input, 'w-auto')}>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>
      )}

      <button type="submit" disabled={pending} className={cn(btnPrimary, 'min-w-40')}>
        {pending ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : record ? 'Save Changes' : kind === 'customer' ? 'Add Customer' : 'Add Collector'}
      </button>
    </form>
  );
}
