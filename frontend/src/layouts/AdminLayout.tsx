import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptText,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { CricketBallMark } from '@/components/cricket/CricketBallMark';
import { IconButton } from '@/components/ui/IconButton';
import { useAdminAuthActions } from '@/hooks/useAdminAuth';

const ADMIN_NAV_ITEMS = [
  { to: '/admin/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/admin/bookings', label: 'Bookings', icon: ReceiptText },
  { to: '/admin/calendar', label: 'Slot Calendar', icon: CalendarDays },
  { to: '/admin/settings', label: 'Settings', icon: SlidersHorizontal },
] as const;

export interface AdminLayoutProps {
  children: ReactNode;
  onLogout?: () => void;
}

export function AdminLayout({ children, onLogout }: AdminLayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const { logoutMutation } = useAdminAuthActions();

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const handleLogout = () => {
    setDrawerOpen(false);
    if (onLogout) {
      onLogout();
      return;
    }
    logoutMutation.mutate(undefined, {
      onError: () => navigate('/admin/login', { replace: true }),
    });
  };

  const renderNavLinks = (mobile = false) => (
    <nav
      className="flex flex-col gap-2"
      aria-label={mobile ? 'Admin Mobile Navigation' : 'Admin Navigation'}
    >
      {ADMIN_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = location.pathname.startsWith(item.to);
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => mobile && setDrawerOpen(false)}
            className={`flex items-center gap-3 min-h-[44px] px-3.5 py-2.5 rounded-sm font-label text-label-lg uppercase text-on-deep-pitch transition-colors duration-state-change ${
              isActive ? 'bg-ink/40' : 'hover:bg-ink/20'
            }`}
          >
            {isActive ? (
              <CricketBallMark size="xs" layoutId={mobile ? undefined : 'admin-nav-ball'} />
            ) : (
              <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
            )}
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-turf-sage text-on-turf-sage turf-texture">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-deep-pitch text-on-deep-pitch border-r border-boundary-sand min-h-screen flex-col justify-between p-6 sticky top-0 h-screen">
        <div className="flex flex-col gap-8">
          <div className="border-b border-boundary-sand/40 pb-5">
            <span className="font-headline text-headline-md uppercase tracking-widest text-on-deep-pitch block">
              Tecton Turf
            </span>
            <span className="font-label text-label-sm uppercase tracking-widest text-on-deep-pitch/85">
              Club Operations
            </span>
          </div>
          {renderNavLinks(false)}
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={logoutMutation.isPending}
          className="flex items-center gap-2.5 min-h-[44px] px-3.5 py-2.5 border border-boundary-sand/40 rounded-sm font-label text-label-md uppercase text-on-deep-pitch hover:bg-ink/30 transition-colors duration-state-change disabled:opacity-60"
        >
          <LogOut className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>{logoutMutation.isPending ? 'Signing out...' : 'Logout'}</span>
        </button>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden bg-deep-pitch text-on-deep-pitch border-b border-boundary-sand px-4 h-16 flex items-center justify-between sticky top-0 z-40">
        <span className="font-headline text-headline-sm uppercase tracking-widest">Tecton Admin</span>
        <IconButton label="Open admin menu" variant="dark" onClick={() => setDrawerOpen(true)}>
          <Menu className="w-5 h-5" aria-hidden="true" />
        </IconButton>
      </header>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 lg:hidden flex bg-ink/60"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDrawerOpen(false);
            }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Admin Navigation Drawer"
              initial={prefersReducedMotion ? false : { x: '-100%' }}
              animate={{ x: 0 }}
              exit={prefersReducedMotion ? undefined : { x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
              className="w-full max-w-xs min-h-screen bg-deep-pitch text-on-deep-pitch border-r border-boundary-sand flex flex-col justify-between p-5"
            >
              <div className="flex flex-col gap-6">
                <div className="flex items-center justify-between pb-4 border-b border-boundary-sand">
                  <h2 className="font-headline text-headline-sm uppercase">Club Operations</h2>
                  <IconButton
                    label="Close admin menu"
                    variant="dark"
                    onClick={() => setDrawerOpen(false)}
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </IconButton>
                </div>
                {renderNavLinks(true)}
              </div>

              <button
                type="button"
                onClick={handleLogout}
                disabled={logoutMutation.isPending}
                className="mt-6 flex items-center gap-2.5 min-h-[44px] px-3.5 py-2.5 border border-boundary-sand/40 rounded-sm font-label text-label-md uppercase text-on-deep-pitch disabled:opacity-60"
              >
                <LogOut className="w-[18px] h-[18px]" aria-hidden="true" />
                <span>Logout</span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
