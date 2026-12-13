import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import { BrandCrestSvg } from '@/components/cricket/BrandCrestSvg';
import { CricketBallMark } from '@/components/cricket/CricketBallMark';
import { FooterBoundaryCurve } from '@/components/cricket/BoundaryArcSvg';
import { buttonClassName } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';

const PUBLIC_NAV_ITEMS = [
  { to: '/', label: 'Home', end: true },
  { to: '/turf', label: 'The Turf', end: false },
  { to: '/book', label: 'Book a Slot', end: false },
  { to: '/manage-booking', label: 'Manage Booking', end: false },
] as const;

export function PublicLayout({ children }: { children: ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  return (
    <div className="min-h-screen flex flex-col bg-turf-sage text-on-turf-sage turf-texture">
      {/* Header */}
      <header className="bg-deep-pitch text-on-deep-pitch border-b border-boundary-sand sticky top-0 z-40">
        <div className="max-w-[1360px] mx-auto px-4 md:px-8 h-16 md:h-20 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 md:gap-3 group shrink-0">
            <BrandCrestSvg className="w-7 h-7 md:w-8 md:h-8" />
            <div className="flex flex-col">
              <span className="font-headline text-headline-sm uppercase tracking-widest leading-none text-on-deep-pitch">
                Tecton Turf
              </span>
              <span className="hidden sm:block font-label text-label-sm uppercase tracking-widest text-on-deep-pitch/85">
                Box Cricket Club
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-6 lg:gap-8" aria-label="Primary Navigation">
            {PUBLIC_NAV_ITEMS.map((item) => {
              const isActive = item.end
                ? location.pathname === item.to
                : location.pathname.startsWith(item.to);
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className="flex items-center gap-2 min-h-[44px] font-label text-label-lg uppercase tracking-wider text-on-deep-pitch hover:text-warm-off-white transition-colors duration-state-change"
                >
                  {isActive && <CricketBallMark size="sm" layoutId="public-nav-ball" />}
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
            <Link
              to="/book"
              className={buttonClassName({
                variant: 'primary',
                size: 'md',
                className: 'hover:bg-warm-beige hover:text-on-warm-beige hover:border-warm-beige',
              })}
            >
              Book a Slot
            </Link>
          </nav>

          {/* Mobile Menu Trigger */}
          <div className="md:hidden">
            <IconButton
              label="Open navigation menu"
              variant="dark"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </IconButton>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 md:hidden flex bg-ink/60"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileMenuOpen(false);
            }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Mobile Navigation"
              initial={prefersReducedMotion ? false : { x: '-100%' }}
              animate={{ x: 0 }}
              exit={prefersReducedMotion ? undefined : { x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
              className="w-full max-w-xs min-h-screen bg-deep-pitch text-on-deep-pitch border-r border-boundary-sand flex flex-col"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-boundary-sand">
                <span className="font-headline text-headline-sm uppercase tracking-widest">
                  Tecton Turf
                </span>
                <IconButton
                  label="Close navigation menu"
                  variant="dark"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </IconButton>
              </div>
              <nav className="p-5 flex flex-col gap-2" aria-label="Mobile Navigation Links">
                {PUBLIC_NAV_ITEMS.map((item) => {
                  const isActive = item.end
                    ? location.pathname === item.to
                    : location.pathname.startsWith(item.to);
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center gap-2.5 min-h-[44px] px-3 py-2.5 rounded-sm font-label text-label-lg uppercase text-on-deep-pitch ${
                        isActive ? 'bg-ink/40' : ''
                      }`}
                    >
                      {isActive && <CricketBallMark size="sm" />}
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
                <Link
                  to="/book"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`${buttonClassName({ variant: 'primary', fullWidth: true })} mt-4`}
                >
                  Book a Slot
                </Link>
              </nav>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">{children}</main>

      {/* Curved Boundary Footer */}
      <FooterBoundaryCurve />
      <footer className="bg-deep-pitch text-on-deep-pitch py-8 md:py-10 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <div className="max-w-[1360px] mx-auto px-4 md:px-8 flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-boundary-sand/30 pb-6 md:pb-8">
          <div className="flex flex-col gap-1">
            <span className="font-headline text-headline-sm md:text-headline-md uppercase tracking-widest">
              Tecton Turf
            </span>
            <span className="font-body text-body-sm text-on-deep-pitch/90">
              Independent Box Cricket Club · One-Hour Slot Bookings
            </span>
          </div>
          <div className="grid grid-cols-2 md:flex md:items-center gap-3 md:gap-8">
            {PUBLIC_NAV_ITEMS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="min-h-[44px] md:min-h-0 flex items-center font-label text-label-md uppercase tracking-wider text-on-deep-pitch hover:text-warm-off-white"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
        <div className="max-w-[1360px] mx-auto px-4 md:px-8 pt-6 flex flex-wrap items-center justify-between gap-3 text-body-sm text-on-deep-pitch">
          <span>© 2026 Tecton Turf. All match slots are 60 minutes.</span>
          <Link
            to="/admin/login"
            className="font-label text-label-sm uppercase tracking-wider text-on-deep-pitch underline underline-offset-4 hover:text-warm-off-white min-h-[44px] inline-flex items-center"
          >
            Admin Login
          </Link>
        </div>
      </footer>
    </div>
  );
}
