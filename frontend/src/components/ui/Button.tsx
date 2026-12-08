import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-cricket-red text-on-cricket-red border border-cricket-red hover:bg-deep-pitch hover:border-deep-pitch',
  secondary:
    'bg-deep-pitch text-on-deep-pitch border border-deep-pitch hover:bg-ink hover:border-ink',
  outline:
    'bg-muted-beige text-on-muted-beige border border-boundary-sand hover:bg-deep-pitch hover:text-on-deep-pitch hover:border-deep-pitch',
  ghost:
    'bg-transparent text-on-warm-beige border border-transparent hover:bg-muted-beige',
  danger:
    'bg-cricket-red text-on-cricket-red border border-cricket-red hover:bg-ink hover:border-ink',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'min-h-[44px] px-5 py-2.5 text-label-lg',
  lg: 'min-h-[48px] px-7 py-3 text-label-lg',
};

export function buttonClassName({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
}: Pick<ButtonProps, 'variant' | 'size' | 'fullWidth' | 'className'>): string {
  return [
    'inline-flex items-center justify-center gap-2 rounded-sm font-label uppercase tracking-wider transition-colors duration-state-change ease-state-change disabled:opacity-60 disabled:cursor-not-allowed select-none',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    fullWidth ? 'w-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
}

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  loading = false,
  leftIcon,
  rightIcon,
  disabled,
  type = 'button',
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={buttonClassName({ variant, size, fullWidth, className })}
      {...props}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" /> : leftIcon}
      <span>{children}</span>
      {!loading && rightIcon}
    </button>
  );
}
