import { forwardRef, type InputHTMLAttributes } from 'react';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, className = '', id, ...props },
  ref,
) {
  return (
    <label
      htmlFor={id}
      className={`inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer select-none ${className}`.trim()}
    >
      <input
        ref={ref}
        id={id}
        type="checkbox"
        className="w-5 h-5 rounded-sm border-boundary-sand bg-input-beige text-cricket-red focus:ring-deep-pitch"
        {...props}
      />
      {label && <span className="font-label text-label-sm uppercase tracking-wider">{label}</span>}
    </label>
  );
});
