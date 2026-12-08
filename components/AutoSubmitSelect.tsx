'use client';

import { cn, input } from '@/lib/ui';

interface AutoSubmitSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  options: { value: string; label: string }[];
}

/** A select inside a GET form that applies its choice straight away. */
export default function AutoSubmitSelect({ options, className, ...props }: AutoSubmitSelectProps) {
  return (
    <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} className={cn(input, 'w-auto py-2', className)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}
