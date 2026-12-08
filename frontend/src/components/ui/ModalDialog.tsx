import { useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';

export interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  role?: 'dialog' | 'alertdialog';
}

const SIZE_CLASSES: Record<NonNullable<ModalDialogProps['size']>, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

/**
 * Accessible modal overlay with reduced-motion-safe entrance transition.
 */
export function ModalDialog({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
  role = 'dialog',
}: ModalDialogProps) {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            role={role}
            aria-modal="true"
            aria-labelledby="tecton-modal-title"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
            className={`w-full ${SIZE_CLASSES[size]} max-h-[90vh] flex flex-col bg-warm-beige text-on-warm-beige border-2 border-deep-pitch rounded-md overflow-hidden`}
          >
            <header className="flex items-center justify-between px-5 sm:px-6 py-4 bg-muted-beige border-b border-boundary-sand shrink-0">
              <h2
                id="tecton-modal-title"
                className="font-headline text-headline-sm uppercase tracking-wide"
              >
                {title}
              </h2>
              <IconButton label="Close dialog" onClick={onClose}>
                <X className="w-5 h-5" aria-hidden="true" />
              </IconButton>
            </header>

            <div className="p-5 sm:p-6 overflow-y-auto flex-1">{children}</div>

            {footer && (
              <footer className="flex flex-wrap items-center justify-end gap-3 px-5 sm:px-6 py-4 bg-muted-beige border-t border-boundary-sand shrink-0">
                {footer}
              </footer>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
