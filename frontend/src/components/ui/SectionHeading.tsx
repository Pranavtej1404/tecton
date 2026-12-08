import type { ReactNode } from 'react';

export interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  as?: 'h1' | 'h2' | 'h3';
  tone?: 'sage' | 'beige' | 'dark';
  creaseMark?: boolean;
  action?: ReactNode;
  className?: string;
}

export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  as: Tag = 'h2',
  tone = 'sage',
  creaseMark = true,
  action,
  className = '',
}: SectionHeadingProps) {
  const titleColor =
    tone === 'dark'
      ? 'text-on-deep-pitch'
      : tone === 'beige'
        ? 'text-on-warm-beige'
        : 'text-on-turf-sage';
  const subColor = tone === 'dark' ? 'text-on-deep-pitch/90' : 'text-secondary-ink';
  const sizeClass =
    Tag === 'h1'
      ? 'font-display text-display-xl-mobile md:text-display-lg uppercase'
      : 'font-headline text-headline-lg-mobile md:text-headline-lg uppercase';

  return (
    <div className={`flex flex-col sm:flex-row sm:items-end justify-between gap-4 ${className}`.trim()}>
      <div className="space-y-1.5">
        {eyebrow && (
          <div className="flex items-center gap-2.5">
            {creaseMark && <span className="h-px w-8 bg-boundary-sand shrink-0" />}
            <span className={`font-label text-label-sm md:text-label-md uppercase tracking-widest ${titleColor}`}>
              {eyebrow}
            </span>
          </div>
        )}
        <Tag className={`${sizeClass} ${titleColor}`}>{title}</Tag>
        {subtitle && <p className={`font-body text-body-md max-w-2xl ${subColor}`}>{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
