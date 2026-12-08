import { lazy, Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RequireAdminAuth } from '@/components/auth/RequireAdminAuth';
import { LoadingIndicator } from '@/components/ui/StateFeedback';
import { HomePage } from '@/pages/public/HomePage';

const TheTurfPage = lazy(() =>
  import('@/pages/public/TheTurfPage').then((m) => ({ default: m.TheTurfPage })),
);
const BookSlotPage = lazy(() =>
  import('@/pages/public/BookSlotPage').then((m) => ({ default: m.BookSlotPage })),
);
const BookingConfirmationPage = lazy(() =>
  import('@/pages/public/BookingConfirmationPage').then((m) => ({
    default: m.BookingConfirmationPage,
  })),
);
const ManageBookingPage = lazy(() =>
  import('@/pages/public/ManageBookingPage').then((m) => ({ default: m.ManageBookingPage })),
);

const AdminLoginPage = lazy(() =>
  import('@/pages/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage })),
);
const AdminDashboardPage = lazy(() =>
  import('@/pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
);
const AdminBookingsPage = lazy(() =>
  import('@/pages/admin/AdminBookingsPage').then((m) => ({ default: m.AdminBookingsPage })),
);
const SlotCalendarPage = lazy(() =>
  import('@/pages/admin/SlotCalendarPage').then((m) => ({ default: m.SlotCalendarPage })),
);
const AdminSettingsPage = lazy(() =>
  import('@/pages/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage })),
);

const ComponentShowcasePage = import.meta.env.DEV
  ? lazy(() =>
      import('@/pages/dev/ComponentShowcasePage').then((m) => ({
        default: m.ComponentShowcasePage,
      })),
    )
  : null;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

function RouteFallback() {
  return (
    <div className="min-h-screen bg-turf-sage turf-texture flex items-center justify-center p-6">
      <LoadingIndicator label="Loading Tecton Turf..." />
    </div>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* Customer Routes */}
        <Route path="/" element={<HomePage />} />
        <Route path="/turf" element={<TheTurfPage />} />
        <Route path="/book" element={<BookSlotPage />} />
        <Route path="/booking-confirmation/:id" element={<BookingConfirmationPage />} />
        <Route path="/manage-booking" element={<ManageBookingPage />} />

        {/* Admin Routes */}
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route
          path="/admin/dashboard"
          element={
            <RequireAdminAuth>
              <AdminDashboardPage />
            </RequireAdminAuth>
          }
        />
        <Route
          path="/admin/bookings"
          element={
            <RequireAdminAuth>
              <AdminBookingsPage />
            </RequireAdminAuth>
          }
        />
        <Route
          path="/admin/calendar"
          element={
            <RequireAdminAuth>
              <SlotCalendarPage />
            </RequireAdminAuth>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <RequireAdminAuth>
              <AdminSettingsPage />
            </RequireAdminAuth>
          }
        />

        {/* Internal Dev-Only Design System Showcase */}
        {import.meta.env.DEV && ComponentShowcasePage && (
          <Route path="/_dev/showcase" element={<ComponentShowcasePage />} />
        )}

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
