import type { ButtonHTMLAttributes } from 'react';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: 'dark' | 'light' | 'ghost';
}

const VARIANT_CLASSES: Record<NonNullable<IconButtonProps['variant']>, string> = {
  dark: 'bg-deep-pitch text-on-deep-pitch border border-boundary-sand hover:bg-ink',
  light: 'bg-muted-beige text-on-muted-beige border border-boundary-sand hover:bg-warm-beige',
  ghost: 'bg-transparent text-secondary-ink border border-transparent hover:text-ink hover:bg-muted-beige/60',
};

/**
 * Accessible square icon button meeting the 44x44px minimum touch target.
 */
export function IconButton({
  label,
  variant = 'light',
  type = 'button',
  className = '',
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-sm transition-colors duration-state-change ${VARIANT_CLASSES[variant]} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}
