import { forwardRef, type SelectHTMLAttributes } from 'react';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { hasError = false, className = '', children, ...props },
  ref,
) {
  return (
    <select
      ref={ref}
      aria-invalid={hasError || undefined}
      className={[
        'w-full min-h-[44px] px-3.5 py-2 bg-input-beige text-on-input-beige border rounded-sm font-body text-body-sm transition-colors duration-state-change focus:ring-1',
        hasError
          ? 'border-cricket-red focus:border-cricket-red focus:ring-cricket-red'
          : 'border-boundary-sand focus:border-deep-pitch focus:ring-deep-pitch',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {children}
    </select>
  );
});
