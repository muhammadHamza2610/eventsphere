import { z } from 'zod';

export const registerSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Valid email address is required').max(191).toLowerCase(),
  phone: z.string().trim().min(7, 'Phone number is too short').max(30).optional().or(z.literal('')),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  confirm_password: z.string().optional(),
  role: z.enum(['attendee', 'organizer']).default('attendee'),
  organization_name: z.string().trim().max(160).optional(),
}).refine((data) => !data.confirm_password || data.password === data.confirm_password, {
  message: 'Passwords do not match',
  path: ['confirm_password'],
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Invalid reset token'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  confirm_password: z.string().optional(),
}).refine((d) => !d.confirm_password || d.password === d.confirm_password, {
  message: 'Passwords do not match',
  path: ['confirm_password'],
});

export const updateProfileSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(30).optional().nullable(),
  bio: z.string().trim().max(1000).optional().nullable(),
  city: z.string().trim().max(100).optional().nullable(),
  country: z.string().trim().max(100).optional().nullable(),
  address: z.string().trim().max(255).optional().nullable(),
  gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say']).optional().nullable(),
  newsletter_opt_in: z.boolean().optional(),
  organization_name: z.string().trim().max(160).optional(),
  website_url: z.string().trim().max(500).optional().nullable(),
});

export const ticketTypeInputSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(350).optional().nullable(),
  price: z.coerce.number().min(0),
  quantity: z.coerce.number().int().min(1).max(100000),
  max_per_order: z.coerce.number().int().min(1).max(50).optional().default(10),
  sales_start_at: z.string().optional().nullable(),
  sales_end_at: z.string().optional().nullable(),
  color: z.string().trim().max(20).optional().default('#4338CA'),
});

export const createEventSchema = z.object({
  title: z.string().trim().min(4, 'Title must be at least 4 characters').max(200),
  category_id: z.coerce.number().int().positive(),
  short_description: z.string().trim().max(320).optional().nullable(),
  description: z.string().trim().min(20, 'Description must be at least 20 characters'),
  banner_url: z.string().trim().max(500).optional().nullable(),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal('')),
  start_time: z.string().min(4).max(10),
  end_time: z.string().min(4).max(10),
  venue_name: z.string().trim().min(2).max(180),
  address: z.string().trim().min(4).max(300),
  city: z.string().trim().min(2).max(100),
  country: z.string().trim().max(100).optional().default('Pakistan'),
  maps_url: z.string().trim().max(600).optional().nullable().or(z.literal('')),
  contact_name: z.string().trim().max(120).optional().nullable(),
  contact_email: z.string().trim().email().optional().nullable().or(z.literal('')),
  contact_phone: z.string().trim().max(30).optional().nullable(),
  capacity: z.coerce.number().int().min(1).max(500000),
  has_seating: z.coerce.boolean().optional().default(false),
  seat_rows: z.coerce.number().int().min(0).max(20).optional().default(0),
  seat_cols: z.coerce.number().int().min(0).max(24).optional().default(0),
  registration_open_at: z.string().optional().nullable(),
  registration_close_at: z.string().optional().nullable(),
  terms_and_conditions: z.string().trim().max(3000).optional().nullable(),
  status: z.enum(['draft', 'pending_approval']).optional().default('pending_approval'),
  ticket_types: z.array(ticketTypeInputSchema).min(1, 'At least one ticket type is required'),
});

export const createBookingSchema = z.object({
  event_id: z.coerce.number().int().positive(),
  attendee_name: z.string().trim().min(2).max(120),
  attendee_email: z.string().trim().email().max(191),
  attendee_phone: z.string().trim().max(30).optional().nullable(),
  payment_method: z.enum(['test_sandbox', 'manual_cash', 'free']).default('test_sandbox'),
  coupon_code: z.string().trim().max(50).optional().nullable(),
  items: z.array(
    z.object({
      ticket_type_id: z.coerce.number().int().positive(),
      quantity: z.coerce.number().int().min(1).max(20),
    })
  ).optional().default([]),
  seat_ids: z.array(z.coerce.number().int().positive()).optional().default([]),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const confirmPaymentSchema = z.object({
  booking_id: z.coerce.number().int().positive(),
  transaction_reference: z.string().min(4).max(100),
  verification_signature: z.string().min(10).max(255),
  simulate_outcome: z.enum(['success', 'failed']).optional().default('success'),
  idempotency_key: z.string().max(100).optional(),
});

export const reserveSeatsSchema = z.object({
  seat_ids: z.array(z.coerce.number().int().positive()).min(1).max(12),
});

export const reviewSchema = z.object({
  event_id: z.coerce.number().int().positive(),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(140).optional().nullable(),
  comment: z.string().trim().min(5, 'Please share a short review (min 5 characters)').max(2000),
});

export const newsletterSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
});

export const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  subject: z.string().trim().min(3).max(180),
  message: z.string().trim().min(10).max(3000),
});
