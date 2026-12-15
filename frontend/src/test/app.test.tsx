import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/App';
import { SlotGrid } from '@/components/booking/SlotGrid';
import { ImageFrame } from '@/components/ui/ImageFrame';
import { normalizeApiBaseUrl } from '@/config/env';
import { getAdminAccessToken, setAdminAccessToken } from '@/services/apiClient';
import {
  addDaysIso,
  summarizeSelectedSlots,
  todayIsoKolkata,
  toggleContiguousSlot,
} from '@/utils/slots';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

function renderAtRoute(initialPath: string) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const SAMPLE_TURF = {
  turf_name: 'Tecton Turf',
  venue_address: '[Venue Address Placeholder — Configure in Admin Settings]',
  contact_number: '[Editable Contact Number]',
  opening_time: '06:00',
  closing_time: '23:00',
  operating_days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
  slot_duration_minutes: 60,
  temp_lock_minutes: 10,
  cancellation_cutoff_hours: 2,
  surface_spec: '[Editable Surface Spec]',
  turf_dimensions: '[Editable Length × Width]',
  facility_notes: {
    lighting: '[Configurable facility note — lighting details]',
    pitch: '[Configurable facility note — pitch & equipment]',
    dugout: '[Configurable facility note — seating & parking]',
  },
  timezone: 'Asia/Kolkata',
};

const SAMPLE_AVAILABILITY = {
  date: '2026-12-10',
  is_operating_day: true,
  opening_time: '06:00',
  closing_time: '23:00',
  slot_duration_minutes: 60,
  timezone: 'Asia/Kolkata',
  slots: [
    { hour: 17, label: '17:00 – 18:00', state: 'booked', is_past: false, is_selectable: false },
    { hour: 18, label: '18:00 – 19:00', state: 'available', is_past: false, is_selectable: true },
    { hour: 19, label: '19:00 – 20:00', state: 'available', is_past: false, is_selectable: true },
    { hour: 20, label: '20:00 – 21:00', state: 'blocked', is_past: false, is_selectable: false },
  ],
};

beforeEach(() => {
  mockFetch.mockReset();
  setAdminAccessToken(null);
});

describe('Slot contiguous rules & UI fallbacks', () => {
  it('enforces contiguous selection and never silently combines gaps', () => {
    let selected = toggleContiguousSlot([], 18);
    selected = toggleContiguousSlot(selected, 19);
    expect(selected).toEqual([18, 19]);
    selected = toggleContiguousSlot(selected, 21);
    expect(selected).toEqual([21]);
    expect(summarizeSelectedSlots([18, 19]).durationLabel).toBe('2 Hours (2 Slots)');
  });

  it('renders graceful ImageFrame fallback when external placeholder image fails', () => {
    render(<ImageFrame src="https://invalid.example/broken.jpg" alt="Turf night view" />);
    const img = screen.getByAltText('Turf night view');
    fireEvent.error(img);
    expect(screen.getByText(/Tecton Turf Venue Visual/i)).toBeInTheDocument();
  });

  it('collapses past slots by default and reveals them on toggle', async () => {
    const user = userEvent.setup();
    render(
      <SlotGrid
        collapsePastByDefault
        selectedHours={[]}
        onToggleSlot={() => {}}
        slots={[
          { hour: 10, label: '10:00 – 11:00', state: 'blocked', isPast: true, isSelectable: false },
          { hour: 19, label: '19:00 – 20:00', state: 'available', isPast: false, isSelectable: true },
        ]}
      />,
    );
    expect(screen.getByText(/1 earlier slot\(s\) passed/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /10:00 – 11:00/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /19:00 – 20:00/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Show Past/i }));
    expect(screen.getByRole('button', { name: /10:00 – 11:00/i })).toBeInTheDocument();
  });
});

describe('Integrated Customer Flows (Sprint 6–8)', () => {
  it('renders Home and The Turf hydrated from /public/turf', async () => {
    mockFetch.mockImplementation(() => jsonResponse(SAMPLE_TURF));

    const home = renderAtRoute('/');
    expect(await screen.findByRole('heading', { name: /Your Game\.\s*Your Ground\./i })).toBeInTheDocument();
    home.unmount();

    const turf = renderAtRoute('/turf');
    expect(await screen.findByText(/\[Editable Surface Spec\]/i)).toBeInTheDocument();
    const mapFrame = screen.getByTitle(/Tecton Turf Location Map/i);
    expect(mapFrame).toHaveAttribute(
      'src',
      'https://www.google.com/maps?q=13.118905,77.631433&z=16&output=embed',
    );
    expect(screen.getByRole('link', { name: /Open in Google Maps/i })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=13.118905,77.631433',
    );
    expect(screen.getByRole('link', { name: /Get Directions/i })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=13.118905,77.631433',
    );
    turf.unmount();
  });

  it('locks slots, prevents disabled slot clicks, creates booking, and shows confirmed page', async () => {
    const user = userEvent.setup();
    const lockExpires = new Date(Date.now() + 9 * 60 * 1000).toISOString();

    mockFetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/public/slots/availability')) {
        return jsonResponse(SAMPLE_AVAILABILITY);
      }
      if (url.includes('/public/slots/locks') && init?.method === 'POST') {
        return jsonResponse(
          {
            lock_group_id: 'lock-grp-1',
            lock_token: 'tok-12345678',
            date: '2026-12-10',
            hours: [18, 19],
            expires_at: lockExpires,
            ttl_seconds: 600,
          },
          201,
        );
      }
      if (url.endsWith('/public/bookings') && init?.method === 'POST') {
        return jsonResponse(
          {
            booking_code: 'TT-20261210-ABCD01',
            customer_name: 'Rohan',
            masked_mobile: '+91 ••••••4821',
            date: '2026-12-10',
            start_time: '18:00',
            end_time: '20:00',
            duration_label: '2 Hours (2 Slots)',
            slot_count: 2,
            status: 'confirmed',
            cancellation_eligible: true,
            cancellation_cutoff_hours: 2,
            eligibility_reason: 'Eligible',
          },
          201,
        );
      }
      if (url.includes('/public/bookings/TT-20261210-ABCD01')) {
        return jsonResponse({
          booking_code: 'TT-20261210-ABCD01',
          customer_name: 'Rohan',
          masked_mobile: '+91 ••••••4821',
          date: '2026-12-10',
          start_time: '18:00',
          end_time: '20:00',
          duration_label: '2 Hours (2 Slots)',
          slot_count: 2,
          status: 'confirmed',
          cancellation_eligible: true,
          cancellation_cutoff_hours: 2,
          eligibility_reason: 'Eligible',
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAtRoute('/book');

    const bookedBtn = await screen.findByRole('button', { name: /17:00 – 18:00/i });
    expect(bookedBtn).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /18:00 – 19:00/i }));
    await user.click(screen.getByRole('button', { name: /19:00 – 20:00/i }));
    expect(screen.getByRole('region', { name: /Selected slot summary/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tomorrow/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Hold Selected Slots/i }));

    expect(await screen.findByText(/Slots Temporarily Locked/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Mobile Number/i), '9820144821');
    await user.click(screen.getByRole('button', { name: /^Confirm Booking$/i }));

    expect(await screen.findByRole('heading', { name: /You're On The Pitch\./i })).toBeInTheDocument();
    expect(await screen.findByText('TT-20261210-ABCD01')).toBeInTheDocument();
    expect(screen.getByText('+91 ••••••4821')).toBeInTheDocument();
  });

  it('shows error state and never plays celebration on missing booking confirmation', async () => {
    mockFetch.mockImplementation(() => jsonResponse({ detail: 'Booking not found.' }, 404));

    renderAtRoute('/booking-confirmation/TT-DOES-NOT-EXIST');
    expect(await screen.findByText(/Booking Confirmation Not Found/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /You're On The Pitch\./i })).not.toBeInTheDocument();
  });

  it('looks up and cancels booking via Manage Booking API', async () => {
    const user = userEvent.setup();
    const activeBooking = {
      booking_code: 'TT-20261210-ABCD01',
      customer_name: 'Rohan',
      masked_mobile: '+91 ••••••4821',
      date: '2026-12-10',
      start_time: '18:00',
      end_time: '20:00',
      duration_label: '2 Hours (2 Slots)',
      slot_count: 2,
      status: 'confirmed',
      cancellation_eligible: true,
      cancellation_cutoff_hours: 2,
      eligibility_reason: 'Eligible (more than 2 hour(s) before match start).',
    };

    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/public/bookings/lookup')) {
        return jsonResponse(activeBooking);
      }
      if (url.includes('/cancel')) {
        return jsonResponse({
          ...activeBooking,
          status: 'cancelled',
          cancellation_eligible: false,
          eligibility_reason: 'Booking already cancelled.',
        });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    });

    renderAtRoute('/manage-booking');
    await user.type(await screen.findByLabelText(/Booking ID/i), 'TT-20261210-ABCD01');
    await user.type(screen.getByLabelText(/Registered Mobile Number/i), '9820144821');
    await user.click(screen.getByRole('button', { name: /Find Booking/i }));

    expect(await screen.findByText('TT-20261210-ABCD01')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Cancel Booking/i }));
    await user.click(screen.getByRole('button', { name: /Confirm Cancellation/i }));

    expect(
      await screen.findByText(/slots have been released back to the turf calendar/i),
    ).toBeInTheDocument();
  });
});

describe('Integrated Admin Flows & Auth Guard (Sprint 6–8)', () => {
  it('redirects unauthenticated /admin/dashboard to /admin/login', async () => {
    mockFetch.mockImplementation(() => jsonResponse({ detail: 'Unauthorized' }, 401));

    renderAtRoute('/admin/dashboard');
    expect(await screen.findByRole('heading', { name: /Admin Access\./i })).toBeInTheDocument();
  });

  it('renders authenticated Admin Dashboard, Bookings, Calendar conflict, and Settings', async () => {
    const user = userEvent.setup();
    mockFetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/admin/auth/me')) {
        return jsonResponse({
          id: 'adm-1',
          username: 'admin',
          email: 'admin@tecton.local',
          full_name: 'Secretary',
          is_active: true,
        });
      }
      if (url.includes('/admin/dashboard')) {
        return jsonResponse({
          date: '2026-12-10',
          todays_bookings_count: 1,
          upcoming_bookings_count: 3,
          available_slots_count: 12,
          blocked_slots_count: 2,
          cancelled_today_count: 0,
          todays_schedule: [],
          recent_activity: [],
        });
      }
      if (url.includes('/admin/bookings/locks/history')) {
        return jsonResponse([
          {
            lock_group_id: 'lock-exp-1',
            payment_ref: 'TTPAY-EXP001',
            customer_name: 'Timeout Guest',
            mobile_number: '9820199911',
            date: '2026-12-10',
            start_hour: 20,
            end_hour: 21,
            start_time: '20:00',
            end_time: '21:00',
            slot_count: 1,
            total_amount_inr: 1000,
            advance_amount_inr: 200,
            status: 'expired',
            expires_at: new Date(Date.now() - 120_000).toISOString(),
            released_at: new Date(Date.now() - 120_000).toISOString(),
            created_at: new Date(Date.now() - 720_000).toISOString(),
          },
        ]);
      }
      if (url.includes('/admin/bookings/locks')) {
        return jsonResponse([]);
      }
      if (url.includes('/admin/bookings')) {
        return jsonResponse([
          {
            id: 'b-1',
            booking_code: 'TT-20261210-ABCD01',
            customer_name: 'Rohan',
            mobile_number: '9820144821',
            date: '2026-12-10',
            start_hour: 18,
            end_hour: 20,
            start_time: '18:00',
            end_time: '20:00',
            slot_count: 2,
            status: 'confirmed',
            source: 'online',
            cancellation_reason: null,
            cancelled_at: null,
            created_at: new Date().toISOString(),
          },
        ]);
      }
      if (url.includes('/admin/calendar/block') && init?.method === 'POST') {
        return jsonResponse(
          { detail: 'Conflict: slot holds confirmed booking TT-20261210-ABCD01.' },
          409,
        );
      }
      if (url.includes('/admin/calendar')) {
        return jsonResponse({
          date: '2026-12-10',
          is_operating_day: true,
          slots: [
            {
              hour: 18,
              label: '18:00 – 19:00',
              state: 'available',
              booking_code: null,
              customer_name: null,
              note: 'Open',
            },
          ],
        });
      }
      if (url.includes('/admin/settings')) {
        return jsonResponse({
          ...SAMPLE_TURF,
          updated_at: new Date().toISOString(),
        });
      }
      return jsonResponse([]);
    });

    const dash = renderAtRoute('/admin/dashboard');
    expect(await screen.findByRole('heading', { name: /Operational Overview/i })).toBeInTheDocument();
    dash.unmount();

    const bookings = renderAtRoute('/admin/bookings');
    expect(await screen.findAllByText('TT-20261210-ABCD01')).not.toHaveLength(0);
    bookings.unmount();

    const cal = renderAtRoute('/admin/calendar');
    const cb = await screen.findByRole('checkbox', { name: /Select/i });
    await user.click(cb);
    await user.click(screen.getByRole('button', { name: /^Block Selected$/i }));
    expect(await screen.findByText(/Conflict: slot holds confirmed booking/i)).toBeInTheDocument();
    cal.unmount();

    renderAtRoute('/admin/settings');
    const fixedInput = await screen.findByLabelText(/Slot Duration \(Fixed\)/i);
    expect((fixedInput as HTMLInputElement).disabled).toBe(true);
    await waitFor(() => {
      expect((screen.getByLabelText(/Temp Lock Duration/i) as HTMLInputElement).value).toBe('10');
    });
  });

  it('normalizes origin-only VITE_API_BASE_URL and sends Bearer token after admin login', async () => {
    expect(normalizeApiBaseUrl(undefined)).toBe('/api/v1');
    expect(normalizeApiBaseUrl('/api/v1/')).toBe('/api/v1');
    expect(normalizeApiBaseUrl('https://tectonbackend.onrender.com')).toBe(
      'https://tectonbackend.onrender.com/api/v1',
    );
    expect(normalizeApiBaseUrl('https://tectonbackend.onrender.com/')).toBe(
      'https://tectonbackend.onrender.com/api/v1',
    );
    expect(normalizeApiBaseUrl('https://tectonbackend.onrender.com/api/v1/')).toBe(
      'https://tectonbackend.onrender.com/api/v1',
    );

    const user = userEvent.setup();
    mockFetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/admin/auth/me')) {
        const authHeader = (init?.headers as Record<string, string> | undefined)?.Authorization;
        if (authHeader === 'Bearer jwt-test-token') {
          return jsonResponse({
            id: 'adm-1',
            username: 'admin',
            email: 'admin@tecton.local',
            full_name: 'Secretary',
            is_active: true,
          });
        }
        return jsonResponse({ detail: 'Unauthorized' }, 401);
      }
      if (url.includes('/admin/auth/login')) {
        return jsonResponse({
          admin: {
            id: 'adm-1',
            username: 'admin',
            email: 'admin@tecton.local',
            full_name: 'Secretary',
            is_active: true,
          },
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          access_token: 'jwt-test-token',
          token_type: 'bearer',
        });
      }
      if (url.includes('/admin/dashboard')) {
        const authHeader = (init?.headers as Record<string, string> | undefined)?.Authorization;
        expect(authHeader).toBe('Bearer jwt-test-token');
        return jsonResponse({
          date: '2026-12-10',
          todays_bookings_count: 0,
          upcoming_bookings_count: 0,
          available_slots_count: 17,
          blocked_slots_count: 0,
          cancelled_today_count: 0,
          todays_schedule: [],
          recent_activity: [],
        });
      }
      return jsonResponse([]);
    });

    renderAtRoute('/admin/login');
    await user.type(await screen.findByLabelText(/Username or Email/i), 'admin');
    await user.type(screen.getByLabelText(/^Password/i), 'StrongPass123!');
    await user.click(screen.getByRole('button', { name: /Login to Operations/i }));

    expect(await screen.findByRole('heading', { name: /Operational Overview/i })).toBeInTheDocument();
    expect(getAdminAccessToken()).toBe('jwt-test-token');
  });

  it('allows freeing a no_show booking slot and selecting future calendar ranges', async () => {
    const user = userEvent.setup();
    const futureEndDate = addDaysIso(todayIsoKolkata(), 3);
    let calendarCalls = 0;

    mockFetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/admin/auth/me')) {
        return jsonResponse({
          id: 'adm-1',
          username: 'pranavtej',
          email: 'npranavtej@gmail.com',
          full_name: 'Pranav Tej',
          is_active: true,
        });
      }
      if (url.includes('/release-slots') && init?.method === 'POST') {
        return jsonResponse({
          id: 'b-ns',
          booking_code: 'TT-20261214-FB81BD',
          customer_name: 'Guest Player',
          mobile_number: '9820144821',
          date: '2026-12-14',
          start_hour: 11,
          end_hour: 12,
          start_time: '11:00',
          end_time: '12:00',
          slot_count: 1,
          status: 'no_show',
          source: 'online',
          slots_active: false,
          cancellation_reason: 'No-show slot released for re-booking',
          cancelled_at: null,
          created_at: new Date().toISOString(),
        });
      }
      if (url.includes('/admin/bookings/locks/history')) {
        return jsonResponse([
          {
            lock_group_id: 'lock-exp-1',
            payment_ref: 'TTPAY-EXP001',
            customer_name: 'Timeout Guest',
            mobile_number: '9820199911',
            date: '2026-12-10',
            start_hour: 20,
            end_hour: 21,
            start_time: '20:00',
            end_time: '21:00',
            slot_count: 1,
            total_amount_inr: 1000,
            advance_amount_inr: 200,
            status: 'expired',
            expires_at: new Date(Date.now() - 120_000).toISOString(),
            released_at: new Date(Date.now() - 120_000).toISOString(),
            created_at: new Date(Date.now() - 720_000).toISOString(),
          },
        ]);
      }
      if (url.includes('/admin/bookings/locks')) {
        return jsonResponse([]);
      }
      if (url.includes('/admin/bookings')) {
        return jsonResponse([
          {
            id: 'b-ns',
            booking_code: 'TT-20261214-FB81BD',
            customer_name: 'Guest Player',
            mobile_number: '9820144821',
            date: '2026-12-14',
            start_hour: 11,
            end_hour: 12,
            start_time: '11:00',
            end_time: '12:00',
            slot_count: 1,
            status: 'no_show',
            source: 'online',
            slots_active: true,
            cancellation_reason: null,
            cancelled_at: null,
            created_at: new Date().toISOString(),
          },
        ]);
      }
      if (url.includes('/admin/calendar/block') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body));
        expect(body.reason).toBe('Scheduled maintenance');
        expect(body.end_date).toBe(futureEndDate);
        return jsonResponse({
          date: body.date,
          end_date: body.end_date,
          blocked_hours: body.hours,
        });
      }
      if (url.includes('/admin/calendar')) {
        calendarCalls += 1;
        return jsonResponse({
          date: '2026-12-10',
          is_operating_day: true,
          slots: [
            {
              hour: 11,
              label: '11:00 – 12:00',
              state: 'available',
              booking_code: null,
              customer_name: null,
              note: 'Open',
            },
          ],
        });
      }
      return jsonResponse([]);
    });

    const bookingsView = renderAtRoute('/admin/bookings');
    const viewButtons = await screen.findAllByRole('button', { name: /^View$/i });
    await user.click(viewButtons[0]);
    const freeBtn = await screen.findByRole('button', { name: /Free Slot for Booking/i });
    await user.click(freeBtn);
    expect(
      await screen.findByText(/Other players can now book this window/i),
    ).toBeInTheDocument();
    bookingsView.unmount();

    renderAtRoute('/admin/calendar');
    await screen.findByRole('button', { name: /Tomorrow/i });
    await user.click(screen.getByRole('button', { name: /Refresh/i }));
    expect(calendarCalls).toBeGreaterThanOrEqual(2);

    fireEvent.change(screen.getByLabelText(/Through Future Date/i), {
      target: { value: futureEndDate },
    });
    await user.type(screen.getByLabelText(/Block Reason/i), 'Scheduled maintenance');
    await user.click(screen.getByRole('checkbox', { name: /Select/i }));
    await user.click(screen.getByRole('button', { name: /^Block Selected$/i }));
    expect(await screen.findByText(/Blocked selected slot\(s\)/i)).toBeInTheDocument();
  });

  it('displays 20% UPI QR, app redirect link, payment ref, and admin payment verification', async () => {
    const user = userEvent.setup();
    const lockExpires = new Date(Date.now() + 9 * 60 * 1000).toISOString();

    mockFetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/public/turf')) {
        return jsonResponse({
          ...SAMPLE_TURF,
          hourly_rate_inr: 1000,
          advance_percent: 20,
          upi_payment_enabled: true,
        });
      }
      if (url.includes('/public/slots/availability')) {
        return jsonResponse(SAMPLE_AVAILABILITY);
      }
      if (url.includes('/public/slots/locks') && init?.method === 'POST') {
        const parsed = init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        expect(parsed.customer_name).toBe('UPI Guest');
        expect(parsed.mobile_number).toBe('9820144821');
        return jsonResponse(
          {
            lock_group_id: 'lock-upi-1',
            lock_token: 'tok-upi-1234',
            date: '2026-12-10',
            hours: [18, 19],
            expires_at: lockExpires,
            ttl_seconds: 600,
            customer_name: 'UPI Guest',
            mobile_number: '9820144821',
            hourly_rate_inr: 1000,
            total_amount_inr: 2000,
            advance_percent: 20,
            advance_amount_inr: 400,
            payment_ref: 'TTPAY-9F2A11',
            upi_id: 'tectonturf@okaxis',
            upi_payee_name: 'Tecton Turf',
            upi_uri:
              'upi://pay?pa=tectonturf%40okaxis&pn=Tecton%20Turf&am=400.00&cu=INR&tn=TTPAY-9F2A11&tr=TTPAY-9F2A11',
          },
          201,
        );
      }
      if (url.endsWith('/public/bookings') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body));
        expect(body.utr_number).toBe('435128901234');
        return jsonResponse(
          {
            booking_code: 'TT-20261210-UPI001',
            customer_name: 'UPI Guest',
            masked_mobile: '+91 ••••••4821',
            date: '2026-12-10',
            start_time: '18:00',
            end_time: '20:00',
            duration_label: '2 Hours (2 Slots)',
            slot_count: 2,
            status: 'confirmed',
            cancellation_eligible: true,
            cancellation_cutoff_hours: 2,
            eligibility_reason: 'Eligible',
            total_amount_inr: 2000,
            advance_amount_inr: 400,
            balance_amount_inr: 1600,
            payment_status: 'pending_verification',
            payment_ref: 'TTPAY-9F2A11',
            utr_number: '435128901234',
          },
          201,
        );
      }
      if (url.includes('/public/bookings/TT-20261210-UPI001')) {
        return jsonResponse({
          booking_code: 'TT-20261210-UPI001',
          customer_name: 'UPI Guest',
          masked_mobile: '+91 ••••••4821',
          date: '2026-12-10',
          start_time: '18:00',
          end_time: '20:00',
          duration_label: '2 Hours (2 Slots)',
          slot_count: 2,
          status: 'confirmed',
          cancellation_eligible: true,
          cancellation_cutoff_hours: 2,
          eligibility_reason: 'Eligible',
          total_amount_inr: 2000,
          advance_amount_inr: 400,
          balance_amount_inr: 1600,
          payment_status: 'pending_verification',
          payment_ref: 'TTPAY-9F2A11',
          utr_number: '435128901234',
        });
      }
      if (url.includes('/admin/auth/me')) {
        return jsonResponse({
          id: 'adm-1',
          username: 'pranavtej',
          email: 'npranavtej@gmail.com',
          full_name: 'Pranav Tej',
          is_active: true,
        });
      }
      if (url.includes('/verify-payment') && init?.method === 'POST') {
        return jsonResponse({
          id: 'b-upi-1',
          booking_code: 'TT-20261210-UPI001',
          customer_name: 'UPI Guest',
          mobile_number: '9820144821',
          date: '2026-12-10',
          start_hour: 18,
          end_hour: 20,
          start_time: '18:00',
          end_time: '20:00',
          slot_count: 2,
          status: 'confirmed',
          source: 'online',
          slots_active: true,
          payment_status: 'verified',
          payment_provider: 'upi_qr',
          payment_ref: 'TTPAY-9F2A11',
          utr_number: '435128901234',
          total_amount_inr: 2000,
          advance_amount_inr: 400,
          cancellation_reason: null,
          cancelled_at: null,
          created_at: new Date().toISOString(),
        });
      }
      if (url.includes('/admin/bookings/locks/history')) {
        return jsonResponse([
          {
            lock_group_id: 'lock-exp-1',
            payment_ref: 'TTPAY-EXP001',
            customer_name: 'Timeout Guest',
            mobile_number: '9820199911',
            date: '2026-12-10',
            start_hour: 20,
            end_hour: 21,
            start_time: '20:00',
            end_time: '21:00',
            slot_count: 1,
            total_amount_inr: 1000,
            advance_amount_inr: 200,
            status: 'expired',
            expires_at: new Date(Date.now() - 120_000).toISOString(),
            released_at: new Date(Date.now() - 120_000).toISOString(),
            created_at: new Date(Date.now() - 720_000).toISOString(),
          },
        ]);
      }
      if (url.includes('/admin/bookings/locks')) {
        return jsonResponse([]);
      }
      if (url.includes('/admin/bookings')) {
        return jsonResponse([
          {
            id: 'b-upi-1',
            booking_code: 'TT-20261210-UPI001',
            customer_name: 'UPI Guest',
            mobile_number: '9820144821',
            date: '2026-12-10',
            start_hour: 18,
            end_hour: 20,
            start_time: '18:00',
            end_time: '20:00',
            slot_count: 2,
            status: 'confirmed',
            source: 'online',
            slots_active: true,
            payment_status: 'pending_verification',
            payment_provider: 'upi_qr',
            payment_ref: 'TTPAY-9F2A11',
            utr_number: '435128901234',
            total_amount_inr: 2000,
            advance_amount_inr: 400,
            cancellation_reason: null,
            cancelled_at: null,
            created_at: new Date().toISOString(),
          },
        ]);
      }
      return jsonResponse([]);
    });

    const bookView = renderAtRoute('/book');
    await user.click(await screen.findByRole('button', { name: /18:00 – 19:00/i }));
    await user.click(screen.getByRole('button', { name: /19:00 – 20:00/i }));

    // Trying to hold slots without Name/Mobile stops and asks for contact first
    await user.click(screen.getByRole('button', { name: /Hold & Pay 20% Advance/i }));
    expect(
      await screen.findByText(/Enter your name \(min 2 characters\) before locking slots/i),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Player Name/i), 'UPI Guest');
    await user.type(screen.getByLabelText(/Mobile Number/i), '9820144821');
    await user.click(screen.getByRole('button', { name: /Hold & Pay 20% Advance/i }));

    expect(await screen.findByLabelText(/UPI advance payment QR code/i)).toBeInTheDocument();
    const upiLink = screen.getByRole('link', { name: /Pay ₹400 in UPI App/i });
    expect(upiLink).toHaveAttribute('href', expect.stringContaining('TTPAY-9F2A11'));

    await user.type(screen.getByLabelText(/UPI UTR \/ Transaction Ref ID/i), '435128901234');
    await user.click(screen.getByRole('button', { name: /^Confirm Booking$/i }));

    expect(await screen.findByText(/TT-20261210-UPI001/i)).toBeInTheDocument();
    expect(screen.getByText(/TTPAY-9F2A11/i)).toBeInTheDocument();
    bookView.unmount();

    renderAtRoute('/admin/bookings');
    expect(await screen.findAllByText('TTPAY-EXP001')).not.toHaveLength(0);
    expect(screen.getAllByText('Timeout Guest').length).toBeGreaterThan(0);
    const viewButtons = await screen.findAllByRole('button', { name: /^View$/i });
    await user.click(viewButtons[0]);
    await user.click(await screen.findByRole('button', { name: /Verify Payment/i }));
    expect(
      await screen.findByText(/Verified 20% UPI advance for TT-20261210-UPI001/i),
    ).toBeInTheDocument();
  });

  it('displays active temp locks on Admin Dashboard and allows early release', async () => {
    const user = userEvent.setup();
    let released = false;

    mockFetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/admin/auth/me')) {
        return jsonResponse({
          id: 'adm-1',
          username: 'admin',
          email: 'admin@tecton.local',
          full_name: 'Secretary',
          is_active: true,
        });
      }
      if (url.includes('/admin/bookings/locks/lock-grp-99/release') && init?.method === 'POST') {
        released = true;
        return jsonResponse({
          lock_group_id: 'lock-grp-99',
          date: '2026-12-10',
          released_hours: [18, 19],
          payment_ref: 'TTPAY-77AB12',
        });
      }
      if (url.includes('/admin/dashboard')) {
        return jsonResponse({
          date: '2026-12-10',
          todays_bookings_count: 1,
          upcoming_bookings_count: 0,
          available_slots_count: released ? 16 : 14,
          blocked_slots_count: 0,
          cancelled_today_count: 0,
          temp_locked_slots_count: released ? 0 : 2,
          todays_schedule: [],
          active_locks: released
            ? []
            : [
                {
                  lock_group_id: 'lock-grp-99',
                  payment_ref: 'TTPAY-77AB12',
                  date: '2026-12-10',
                  start_hour: 18,
                  end_hour: 20,
                  start_time: '18:00',
                  end_time: '20:00',
                  slot_count: 2,
                  total_amount_inr: 2000,
                  advance_amount_inr: 400,
                  expires_at: new Date(Date.now() + 8 * 60_000).toISOString(),
                  created_at: new Date().toISOString(),
                },
              ],
          recent_activity: [],
        });
      }
      return jsonResponse([]);
    });

    renderAtRoute('/admin/dashboard');

    expect(await screen.findByText(/Active Temp Locks \(Checkout Holds\)/i)).toBeInTheDocument();
    expect(screen.getAllByText('TTPAY-77AB12').length).toBeGreaterThan(0);
    expect(screen.getByText(/1 Active Hold/i)).toBeInTheDocument();

    const releaseButtons = screen.getAllByRole('button', { name: /Release Lock/i });
    await user.click(releaseButtons[0]);

    expect(
      await screen.findByText(/Released temporary lock \(TTPAY-77AB12\)/i),
    ).toBeInTheDocument();
    expect(await screen.findByText(/0 Active Holds/i)).toBeInTheDocument();
  });

  it('allows adding scheduled discounts in Admin Dashboard and auto-reduces client prices', async () => {
    const user = userEvent.setup();
    let createdDiscount: {
      id: string;
      name: string;
      discount_percent: number;
      start_date: string;
      end_date: string;
      start_hour: number | null;
      end_hour: number | null;
      time_window_label: string;
      is_active: boolean;
      created_at: string;
    } | null = null;

    mockFetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/admin/auth/me')) {
        return jsonResponse({
          id: 'adm-1',
          username: 'admin',
          email: 'admin@tecton.local',
          full_name: 'Secretary',
          is_active: true,
        });
      }
      if (url.includes('/admin/discounts') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body));
        createdDiscount = {
          id: 'disc-1',
          name: body.name,
          discount_percent: body.discount_percent,
          start_date: body.start_date,
          end_date: body.end_date,
          start_hour: body.start_hour ?? null,
          end_hour: body.end_hour ?? null,
          time_window_label: 'All Day',
          is_active: true,
          created_at: new Date().toISOString(),
        };
        return jsonResponse(createdDiscount, 201);
      }
      if (url.includes('/admin/dashboard')) {
        return jsonResponse({
          date: '2026-12-10',
          todays_bookings_count: 0,
          upcoming_bookings_count: 0,
          available_slots_count: 14,
          blocked_slots_count: 0,
          cancelled_today_count: 0,
          temp_locked_slots_count: 0,
          todays_schedule: [],
          active_locks: [],
          discounts: createdDiscount ? [createdDiscount] : [],
          recent_activity: [],
        });
      }
      if (url.includes('/public/turf')) {
        return jsonResponse({
          ...SAMPLE_TURF,
          hourly_rate_inr: 1000,
          advance_percent: 20,
          upi_payment_enabled: true,
          active_discounts: [
            {
              id: 'disc-1',
              name: 'Launch Offer',
              discount_percent: 20,
              start_date: '2026-12-10',
              end_date: '2026-12-15',
              start_hour: null,
              end_hour: null,
              time_window_label: 'All Day',
            },
          ],
        });
      }
      if (url.includes('/public/slots/availability')) {
        return jsonResponse({
          ...SAMPLE_AVAILABILITY,
          slots: [
            {
              hour: 18,
              label: '18:00 – 19:00',
              state: 'available',
              is_past: false,
              is_selectable: true,
              base_price_inr: 1000,
              discount_percent: 20,
              effective_price_inr: 800,
              discount_label: 'Launch Offer',
            },
            {
              hour: 19,
              label: '19:00 – 20:00',
              state: 'available',
              is_past: false,
              is_selectable: true,
              base_price_inr: 1000,
              discount_percent: 20,
              effective_price_inr: 800,
              discount_label: 'Launch Offer',
            },
          ],
        });
      }
      return jsonResponse([]);
    });

    const adminView = renderAtRoute('/admin/dashboard');
    await user.type(await screen.findByLabelText(/Offer Title/i), 'Launch Offer');
    const pctInput = screen.getByLabelText(/Discount \(%\)/i);
    await user.clear(pctInput);
    await user.type(pctInput, '20');
    await user.click(screen.getByRole('button', { name: /Add Discount/i }));

    expect(await screen.findByText(/Added 20% OFF discount "Launch Offer"/i)).toBeInTheDocument();
    expect(screen.getAllByText('20% OFF').length).toBeGreaterThan(0);
    adminView.unmount();

    renderAtRoute('/book');
    expect(await screen.findByText(/Active Discount Offers/i)).toBeInTheDocument();
    expect(screen.getAllByText('₹800').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: /18:00 – 19:00/i }));
    await user.click(screen.getByRole('button', { name: /19:00 – 20:00/i }));

    expect(screen.getByText(/20% OFF · Launch Offer/i)).toBeInTheDocument();
    expect(screen.getByText('-₹400')).toBeInTheDocument();
    expect(screen.getByText('₹1,600')).toBeInTheDocument();
    expect(screen.getByText('₹320')).toBeInTheDocument();
  });
});
