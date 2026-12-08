import { forwardRef, type InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  mono?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { hasError = false, mono = false, className = '', ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={hasError || undefined}
      className={[
        'w-full min-h-[44px] px-3.5 py-2.5 bg-input-beige text-on-input-beige placeholder-secondary-ink border rounded-sm transition-colors duration-state-change focus:ring-1 disabled:bg-muted-beige disabled:text-secondary-ink disabled:cursor-not-allowed',
        mono ? 'font-mono text-mono-md' : 'font-body text-body-md',
        hasError
          ? 'border-cricket-red focus:border-cricket-red focus:ring-cricket-red'
          : 'border-boundary-sand focus:border-deep-pitch focus:ring-deep-pitch',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    />
  );
});
