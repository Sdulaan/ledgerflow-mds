'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Plus } from 'lucide-react';
import { cn } from '@/lib/ui';

export interface CustomerOption {
  id: string;
  name: string;
  is_active: boolean;
}

interface CustomerCellProps {
  id: string;
  value: string;
  customerId: string;
  customers: CustomerOption[];
  disabled?: boolean;
  className?: string;
  onChange: (name: string, customerId: string) => void;
  /** Creates a customer from the typed name; resolves with the new option. */
  onCreate: (name: string) => Promise<CustomerOption | null>;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}

const MAX_SHOWN = 50;

/** Spreadsheet cell with customer-name autocomplete. The list is portalled so the grid's scroll box never clips it. */
export default function CustomerCell({ id, value, customerId, customers, disabled, className, onChange, onCreate, onKeyDown }: CustomerCellProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [creating, setCreating] = useState(false);

  const q = value.trim().toLowerCase();
  const matches = useMemo(() => {
    const list = customers.filter((c) => c.is_active || c.id === customerId);
    if (!q) return list.slice(0, MAX_SHOWN);
    const starts = list.filter((c) => c.name.toLowerCase().startsWith(q));
    const contains = list.filter((c) => !c.name.toLowerCase().startsWith(q) && c.name.toLowerCase().includes(q));
    return [...starts, ...contains].slice(0, MAX_SHOWN);
  }, [customers, customerId, q]);
  const exact = customers.some((c) => c.name.toLowerCase() === q);
  const canAdd = q.length > 0 && !exact;
  const count = matches.length + (canAdd ? 1 : 0);

  // The list is positioned once when it opens, so close it if anything scrolls.
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!listRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const show = () => {
    if (disabled) return;
    setRect(inputRef.current?.getBoundingClientRect() ?? null);
    setOpen(true);
  };

  const choose = (c: CustomerOption) => {
    onChange(c.name, c.id);
    setOpen(false);
  };

  const create = async () => {
    setCreating(true);
    const c = await onCreate(value.trim());
    setCreating(false);
    if (c) choose(c);
  };

  const keyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => (count ? (a + step + count) % count : 0));
      return;
    }
    if (open && e.key === 'Enter' && count > 0) {
      e.preventDefault();
      if (active < matches.length) choose(matches[active]);
      else void create();
      return;
    }
    if (open && e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key === 'Tab') setOpen(false);
    onKeyDown?.(e);
  };

  return (
    <>
      <input
        ref={inputRef}
        id={id}
        value={value}
        disabled={disabled}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        onChange={(e) => {
          const name = e.target.value;
          const match = customers.find((c) => c.name.toLowerCase() === name.trim().toLowerCase());
          onChange(name, match?.id ?? '');
          setActive(0);
          show();
        }}
        onFocus={show}
        onClick={show}
        onBlur={() => setOpen(false)}
        onKeyDown={keyDown}
        className={cn(className, value && !customerId && 'text-bounced')}
      />
      {open && rect && count > 0 &&
        createPortal(
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            onMouseDown={(e) => e.preventDefault()}
            style={{ position: 'fixed', top: rect.bottom + 4, left: rect.left, width: Math.max(rect.width, 280) }}
            className="z-50 max-h-64 overflow-y-auto rounded-lg border border-line bg-surface py-1 text-sm shadow-lg"
          >
            {matches.map((c, i) => (
              <li
                key={c.id}
                role="option"
                aria-selected={c.id === customerId}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(c)}
                className={cn('mx-1 cursor-pointer truncate rounded-md px-2.5 py-1.5 text-fg', i === active && 'bg-surface-2', c.id === customerId && 'font-medium text-brand')}
              >
                {c.name}
              </li>
            ))}
            {canAdd && (
              <li
                role="option"
                aria-selected={false}
                onMouseEnter={() => setActive(matches.length)}
                onClick={() => void create()}
                className={cn(
                  'mx-1 flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 font-medium text-brand',
                  matches.length > 0 && 'mt-1 border-t border-line',
                  active === matches.length && 'bg-surface-2'
                )}
              >
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                <span className="truncate">Add “{value.trim()}”</span>
              </li>
            )}
          </ul>,
          document.body
        )}
    </>
  );
}
