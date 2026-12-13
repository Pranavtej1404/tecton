import { z } from 'zod';

export const guestBookingSchema = z.object({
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
  utrNumber: z
    .string()
    .trim()
    .max(35, 'UTR / Transaction ID must be 35 characters or fewer.')
    .optional()
    .or(z.literal('')),
});

export type GuestBookingFormValues = z.infer<typeof guestBookingSchema>;

export const manageBookingLookupSchema = z.object({
  bookingCode: z
    .string()
    .trim()
    .min(4, 'Enter your Booking ID (e.g. TT-PREVIEW-0842).')
    .max(32, 'Booking ID is too long.'),
  mobileNumber: z
    .string()
    .trim()
    .regex(/^[0-9]{10}$/, 'Enter the 10-digit registered mobile number.'),
});

export type ManageBookingLookupValues = z.infer<typeof manageBookingLookupSchema>;
