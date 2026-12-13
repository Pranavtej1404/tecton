import type { HourlySlot } from '@/types/booking';

export function padHour(hour: number): string {
  return `${hour < 10 ? '0' : ''}${hour}:00`;
}

export function formatHourRange(startHour: number, endHour: number): string {
  return `${padHour(startHour)} – ${padHour(endHour)}`;
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '--';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function todayIsoKolkata(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function addDaysIso(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

export function formatShortChipDate(isoDate: string, todayIso: string): string {
  if (isoDate === todayIso) return 'Today';
  if (isoDate === addDaysIso(todayIso, 1)) return 'Tomorrow';
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function maskMobileNumber(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `+91 ••••••${digits.slice(-4)}`;
}

/**
 * Enforce strict contiguous 1-hour slot selection:
 * - Selecting an adjacent slot extends the contiguous block.
 * - Selecting a non-adjacent slot starts a fresh single-hour selection (never silently combines gaps).
 * - Deselecting an edge removes that hour; deselecting an interior hour trims from that hour onward.
 */
export function toggleContiguousSlot(selectedHours: number[], targetHour: number): number[] {
  const sorted = [...selectedHours].sort((a, b) => a - b);
  const isSelected = sorted.includes(targetHour);

  if (isSelected) {
    if (sorted.length === 1) return [];
    const minHour = sorted[0];
    const maxHour = sorted[sorted.length - 1];
    if (targetHour === minHour || targetHour === maxHour) {
      return sorted.filter((h) => h !== targetHour);
    }
    return sorted.filter((h) => h < targetHour);
  }

  if (sorted.length === 0) return [targetHour];
  const minHour = sorted[0];
  const maxHour = sorted[sorted.length - 1];

  if (targetHour === minHour - 1 || targetHour === maxHour + 1) {
    return [...sorted, targetHour].sort((a, b) => a - b);
  }

  return [targetHour];
}

export function summarizeSelectedSlots(selectedHours: number[]): {
  startTime: string;
  endTime: string;
  durationLabel: string;
  slotCount: number;
} {
  if (selectedHours.length === 0) {
    return {
      startTime: '--:--',
      endTime: '--:--',
      durationLabel: '0 Hours (0 Slots)',
      slotCount: 0,
    };
  }
  const sorted = [...selectedHours].sort((a, b) => a - b);
  const count = sorted.length;
  return {
    startTime: padHour(sorted[0]),
    endTime: padHour(sorted[count - 1] + 1),
    durationLabel: count === 1 ? '1 Hour (1 Slot)' : `${count} Hours (${count} Slots)`,
    slotCount: count,
  };
}

export function buildHourlySlotsFromHours(
  startHour: number,
  endHour: number,
  overrides: Partial<Record<number, Omit<HourlySlot, 'hour' | 'label'>>> = {},
): HourlySlot[] {
  const slots: HourlySlot[] = [];
  for (let hour = startHour; hour < endHour; hour += 1) {
    const override = overrides[hour];
    slots.push({
      hour,
      label: formatHourRange(hour, hour + 1),
      state: override?.state ?? 'available',
      note: override?.note,
      bookingCode: override?.bookingCode,
      customerName: override?.customerName,
    });
  }
  return slots;
}
