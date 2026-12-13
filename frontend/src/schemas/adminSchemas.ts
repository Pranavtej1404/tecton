import { z } from 'zod';

export const adminLoginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, 'Enter your admin username or email.'),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters.'),
});

export type AdminLoginValues = z.infer<typeof adminLoginSchema>;

export const manualBookingSchema = z.object({
  customerName: z
    .string()
    .trim()
    .max(80, 'Name must be 80 characters or fewer.')
    .optional()
    .or(z.literal('')),
  mobileNumber: z
    .string()
    .trim()
    .regex(/^[0-9]{10}$/, 'Enter a valid 10-digit mobile number.'),
});

export type ManualBookingValues = z.infer<typeof manualBookingSchema>;

export const adminSettingsSchema = z
  .object({
    turfName: z.string().trim().min(2, 'Turf name is required.').max(80),
    openingTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format.'),
    closingTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format.'),
    operatingDays: z
      .array(z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']))
      .min(1, 'Select at least one operating day.'),
    tempLockMinutes: z.coerce
      .number()
      .int()
      .min(2, 'Minimum lock duration is 2 minutes.')
      .max(30, 'Maximum lock duration is 30 minutes.'),
    cancellationCutoffHours: z.coerce
      .number()
      .int()
      .min(1, 'Minimum cancellation cutoff is 1 hour.')
      .max(48, 'Maximum cancellation cutoff is 48 hours.'),
    hourlyRateInr: z.coerce
      .number()
      .int()
      .min(0, 'Hourly rate cannot be negative.')
      .max(50000, 'Hourly rate cannot exceed ₹50,000.'),
    advancePercent: z.coerce
      .number()
      .int()
      .min(0, 'Advance percentage must be 0–100.')
      .max(100, 'Advance percentage must be 0–100.'),
    contactNumber: z
      .string()
      .trim()
      .max(25, 'Contact number is too long.')
      .optional()
      .or(z.literal('')),
    venueAddress: z
      .string()
      .trim()
      .max(240, 'Address must be 240 characters or fewer.')
      .optional()
      .or(z.literal('')),
  })
  .refine((data) => data.closingTime > data.openingTime, {
    message: 'Closing time must be later than opening time.',
    path: ['closingTime'],
  });

export type AdminSettingsValues = z.infer<typeof adminSettingsSchema>;
