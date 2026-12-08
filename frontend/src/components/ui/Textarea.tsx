import { forwardRef, type TextareaHTMLAttributes } from 'react';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { hasError = false, className = '', rows = 3, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={hasError || undefined}
      className={[
        'w-full min-h-[88px] px-3.5 py-2.5 bg-input-beige text-on-input-beige placeholder-secondary-ink border rounded-sm font-body text-body-md transition-colors duration-state-change focus:ring-1',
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
