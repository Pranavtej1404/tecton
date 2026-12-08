export interface DividerProps {
  variant?: 'solid' | 'crease';
  className?: string;
}

/**
 * Pitch-inspired horizontal divider.
 */
export function Divider({ variant = 'solid', className = '' }: DividerProps) {
  if (variant === 'crease') {
    return (
      <div className={`flex items-center gap-3 ${className}`.trim()} aria-hidden="true">
        <span className="h-px flex-1 bg-boundary-sand" />
        <span className="w-2 h-2 rounded-full bg-cricket-red" />
        <span className="h-px flex-1 bg-boundary-sand" />
      </div>
    );
  }

  return <hr className={`border-0 border-t border-boundary-sand ${className}`.trim()} />;
}
