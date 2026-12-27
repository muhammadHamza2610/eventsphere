export type UserRole = 'super_admin' | 'organizer' | 'attendee' | 'staff';

export interface User {
  id: number;
  full_name: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  status: 'active' | 'inactive' | 'suspended';
  email_verified: boolean;
  avatar_url?: string | null;
  bio?: string | null;
  city?: string | null;
  country?: string;
  address?: string | null;
  gender?: string | null;
  newsletter_opt_in?: boolean;
  organizer_profile?: {
    id: number;
    organization_name: string;
    verification_status: string;
    website_url?: string | null;
    description?: string | null;
  } | null;
  created_at?: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  color?: string;
  event_count?: number;
}

export interface TicketType {
  id: number;
  event_id: number;
  name: string;
  description?: string;
  price: number;
  quantity: number;
  available_quantity: number;
  max_per_order: number;
  color?: string;
}

export interface Seat {
  id: number;
  event_id: number;
  ticket_type_id?: number;
  section: string;
  row_label: string;
  seat_number: number;
  seat_code: string;
  seat_type: 'standard' | 'vip' | 'accessible' | 'disabled';
  price: number;
  status: 'available' | 'reserved' | 'booked' | 'disabled';
  ticket_type_name?: string;
  ticket_type_color?: string;
  reserved_by_me?: boolean;
}

export interface Review {
  id: number;
  rating: number;
  title?: string;
  comment: string;
  full_name: string;
  avatar_url?: string | null;
  created_at: string;
  event_title?: string;
  status?: string;
}

export interface EventItem {
  id: number;
  organizer_id?: number;
  title: string;
  slug: string;
  short_description?: string;
  description?: string;
  banner_url?: string | null;
  event_date: string;
  end_date?: string;
  start_time: string;
  end_time: string;
  venue_name: string;
  address?: string;
  city: string;
  country?: string;
  maps_url?: string | null;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  capacity: number;
  has_seating: number | boolean;
  seat_rows?: number;
  seat_cols?: number;
  terms_and_conditions?: string | null;
  is_featured: number | boolean;
  is_trending: number | boolean;
  status: string;
  views_count?: number;
  category_id: number;
  category_name: string;
  category_slug: string;
  category_color: string;
  organizer_name?: string;
  organization_name?: string;
  organizer_verified?: string;
  organizer_description?: string;
  min_price?: number;
  max_price?: number;
  available_tickets?: number;
  tickets_sold?: number;
  revenue?: number;
  avg_rating?: number;
  review_count?: number;
  ticket_types?: TicketType[];
  reviews?: Review[];
  is_wishlisted?: boolean;
}

export interface Booking {
  id: number;
  booking_reference: string;
  event_id: number;
  event_title: string;
  event_slug?: string;
  banner_url?: string | null;
  event_date: string;
  start_time?: string;
  end_time?: string;
  venue_name?: string;
  address?: string;
  city?: string;
  attendee_name: string;
  attendee_email: string;
  attendee_phone?: string;
  total_quantity: number;
  subtotal: number;
  discount_amount: number;
  service_fee: number;
  tax_amount: number;
  total_amount: number;
  currency: string;
  payment_method: string;
  payment_status: 'pending' | 'paid' | 'failed' | 'refunded' | 'partially_refunded';
  booking_status: 'pending' | 'confirmed' | 'cancelled' | 'completed' | 'refund_requested';
  cancellation_reason?: string | null;
  tickets_count?: number;
  has_reviewed?: number;
  created_at: string;
  items?: Array<{
    id: number;
    ticket_type_name: string;
    seat_code?: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }>;
  tickets?: Ticket[];
  payments?: Array<{
    id: number;
    provider: string;
    transaction_reference: string;
    amount: number;
    currency: string;
    status: string;
    verification_signature?: string;
    paid_at?: string;
  }>;
  refunds?: Array<{
    id: number;
    amount: number;
    reason: string;
    status: string;
    admin_notes?: string;
    created_at: string;
  }>;
}

export interface Ticket {
  id: number;
  ticket_code: string;
  booking_id: number;
  booking_reference?: string;
  event_id: number;
  event_title?: string;
  event_date?: string;
  start_time?: string;
  end_time?: string;
  venue_name?: string;
  city?: string;
  ticket_type_name: string;
  seat_code?: string | null;
  attendee_name: string;
  attendee_email: string;
  qr_payload?: string;
  qr_data_url?: string;
  status: 'valid' | 'used' | 'cancelled' | 'refunded';
  checked_in_at?: string | null;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: string;
  link?: string | null;
  is_read: number | boolean;
  created_at: string;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}
