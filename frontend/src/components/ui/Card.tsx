import type { HTMLAttributes, ReactNode } from 'react';

export type CardVariant = 'warm-beige' | 'muted-beige' | 'moss-grey' | 'deep-pitch';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  emphasized?: boolean;
  paperTexture?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  'warm-beige': 'bg-warm-beige text-on-warm-beige',
  'muted-beige': 'bg-muted-beige text-on-muted-beige',
  'moss-grey': 'bg-moss-grey text-on-moss-grey',
  'deep-pitch': 'bg-deep-pitch text-on-deep-pitch',
};

export function Card({
  variant = 'warm-beige',
  emphasized = false,
  paperTexture = false,
  className = '',
  children,
  ...props
}: CardProps) {
  const borderClass = emphasized ? 'border-2 border-deep-pitch' : 'border border-boundary-sand';
  const textureClass = paperTexture && variant === 'warm-beige' ? 'paper-texture' : '';

  return (
    <div
      className={`rounded-md ${VARIANT_CLASSES[variant]} ${borderClass} ${textureClass} ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}
