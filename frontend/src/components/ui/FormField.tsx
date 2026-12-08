import type { ReactNode } from 'react';

export interface FormFieldProps {
  id?: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}

export function FormField({
  id,
  label,
  required = false,
  hint,
  error,
  children,
  className = '',
}: FormFieldProps) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`.trim()}>
      <label
        htmlFor={id}
        className="font-label text-label-md uppercase tracking-wider text-on-warm-beige"
      >
        {label}
        {required && <span className="text-cricket-red ml-0.5">*</span>}
      </label>
      {children}
      {hint && !error && <p className="font-body text-body-sm text-secondary-ink">{hint}</p>}
      {error && (
        <p role="alert" className="font-body text-body-sm font-medium text-cricket-red">
          {error}
        </p>
      )}
    </div>
  );
}
