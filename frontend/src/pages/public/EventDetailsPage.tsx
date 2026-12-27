import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Calendar,
  Clock,
  MapPin,
  Heart,
  Star,
  ExternalLink,
  Armchair,
  Ticket,
  ShieldCheck,
  Tag,
  Flag,
  CheckCircle2,
  Minus,
  Plus,
  CreditCard,
  AlertCircle,
} from 'lucide-react';
import { api, extractErrorMessage, resolveAssetUrl } from '../../services/api';
import { EventItem, Seat } from '../../types';
import { formatAmount, formatCurrency, formatEventDate, formatTime } from '../../utils/format';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { LoadingSpinner, Modal } from '../../components/UI';
import { SeatMap } from '../../components/SeatMap';

export function EventDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { socket } = useSocket();
  const toast = useToast();

  const [event, setEvent] = useState<EventItem | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [loading, setLoading] = useState(true);
  const [wishlisted, setWishlisted] = useState(false);

  // Booking selection
  const [qtyMap, setQtyMap] = useState<Record<number, number>>({});
  const [selectedSeats, setSelectedSeats] = useState<Seat[]>([]);
  const [attendeeName, setAttendeeName] = useState('');
  const [attendeeEmail, setAttendeeEmail] = useState('');
  const [attendeePhone, setAttendeePhone] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponApplied, setCouponApplied] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'test_sandbox' | 'manual_cash'>('test_sandbox');
  const [submitting, setSubmitting] = useState(false);

  // Payment confirmation modal
  const [sandboxIntent, setSandboxIntent] = useState<{
    booking_id: number;
    booking_reference: string;
    total_amount: number;
    currency: string;
    transaction_reference: string;
    verification_signature: string;
  } | null>(null);
  const [confirmingPay, setConfirmingPay] = useState(false);

  // Review form
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Report modal
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Misleading information');

  const fetchEvent = useCallback(async () => {
    try {
      const { data } = await api.get(`/events/${id}`);
      const ev = data.data.event as EventItem;
      setEvent(ev);
      setWishlisted(Boolean(ev.is_wishlisted));
      if (ev.has_seating) {
        const sRes = await api.get(`/events/${ev.id}/seats`);
        setSeats(sRes.data.data.seats || []);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Event not found'));
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    fetchEvent();
  }, [fetchEvent]);

  useEffect(() => {
    if (user) {
      setAttendeeName((v) => v || user.full_name);
      setAttendeeEmail((v) => v || user.email);
      setAttendeePhone((v) => v || user.phone || '');
    }
  }, [user]);

  // Real-time availability & seat updates via Socket.IO
  useEffect(() => {
    if (!socket || !event?.id) return;
    socket.emit('join:event', event.id);
    const refresh = () => fetchEvent();
    socket.on('availability:updated', refresh);
    socket.on('seats:updated', refresh);
    return () => {
      socket.emit('leave:event', event.id);
      socket.off('availability:updated', refresh);
      socket.off('seats:updated', refresh);
    };
  }, [socket, event?.id, fetchEvent]);

  const handleToggleWishlist = async () => {
    if (!user) return navigate('/login');
    if (!event) return;
    try {
      const { data } = await api.post(`/wishlist/${event.id}`);
      setWishlisted(data.data.saved);
      toast.success(data.message);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const toggleSeat = (seat: Seat) => {
    setSelectedSeats((prev) => {
      const exists = prev.some((s) => s.id === seat.id);
      if (exists) return prev.filter((s) => s.id !== seat.id);
      if (prev.length >= 10) {
        toast.warning('You can select up to 10 seats per booking.');
        return prev;
      }
      return [...prev, seat];
    });
  };

  const adjustQty = (ttId: number, delta: number, max: number) => {
    setQtyMap((prev) => {
      const next = Math.max(0, Math.min(max, (prev[ttId] || 0) + delta));
      return { ...prev, [ttId]: next };
    });
  };

  const isSeated = Boolean(event?.has_seating);
  const ticketSubtotal = isSeated
    ? selectedSeats.reduce((sum, s) => sum + Number(s.price), 0)
    : (event?.ticket_types || []).reduce((sum, tt) => sum + (qtyMap[tt.id] || 0) * Number(tt.price), 0);
  const totalSelectedCount = isSeated
    ? selectedSeats.length
    : Object.values(qtyMap).reduce((sum, n) => sum + n, 0);
  const discountedSub = Math.max(0, ticketSubtotal - couponDiscount);
  const estimatedFee = discountedSub > 0 ? Math.round(discountedSub * 0.025 * 100) / 100 : 0;
  const estimatedTotal = Math.round((discountedSub + estimatedFee) * 100) / 100;

  const applyCoupon = async () => {
    if (!couponCode.trim() || !event) return;
    try {
      const { data } = await api.get('/bookings/validate-coupon', {
        params: { code: couponCode.trim(), event_id: event.id, subtotal: ticketSubtotal },
      });
      setCouponDiscount(Number(data.data.coupon.discount_amount));
      setCouponApplied(data.data.coupon.code);
      toast.success(`Coupon ${data.data.coupon.code} applied!`);
    } catch (err) {
      setCouponDiscount(0);
      setCouponApplied('');
      toast.error(extractErrorMessage(err));
    }
  };

  const handleBook = async () => {
    if (!user) {
      toast.info('Please sign in to book tickets.');
      return navigate('/login', { state: { from: `/events/${event?.slug || event?.id}` } });
    }
    if (!event) return;
    if (totalSelectedCount === 0) {
      return toast.warning(isSeated ? 'Select at least one seat.' : 'Select at least one ticket.');
    }
    if (!attendeeName.trim() || !attendeeEmail.trim()) {
      return toast.warning('Enter attendee name and email.');
    }

    setSubmitting(true);
    try {
      // Reserve seats first if seated event
      if (isSeated) {
        await api.post(`/events/${event.id}/seats/reserve`, {
          seat_ids: selectedSeats.map((s) => s.id),
        });
      }

      const payload = {
        event_id: event.id,
        attendee_name: attendeeName.trim(),
        attendee_email: attendeeEmail.trim(),
        attendee_phone: attendeePhone.trim() || null,
        payment_method: estimatedTotal === 0 ? 'free' : paymentMethod,
        coupon_code: couponApplied || null,
        seat_ids: isSeated ? selectedSeats.map((s) => s.id) : [],
        items: isSeated
          ? []
          : Object.entries(qtyMap)
              .filter(([, q]) => q > 0)
              .map(([ttId, q]) => ({ ticket_type_id: Number(ttId), quantity: q })),
      };

      const { data } = await api.post('/bookings', payload);
      const resData = data.data;

      if (resData.payment_status === 'paid') {
        toast.success('Booking confirmed! Your QR tickets are ready.');
        return navigate(`/bookings/${resData.booking_id}`);
      }

      if (resData.payment_intent) {
        setSandboxIntent({
          booking_id: resData.booking_id,
          booking_reference: resData.booking_reference,
          total_amount: resData.pricing.totalAmount,
          currency: resData.currency,
          transaction_reference: resData.payment_intent.transactionReference,
          verification_signature: resData.payment_intent.verificationSignature,
        });
      } else {
        toast.success('Cash booking created! Awaiting organizer confirmation.');
        navigate(`/bookings/${resData.booking_id}`);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
      fetchEvent();
    } finally {
      setSubmitting(false);
    }
  };

  const handleSandboxConfirm = async (outcome: 'success' | 'failed') => {
    if (!sandboxIntent) return;
    setConfirmingPay(true);
    try {
      const { data } = await api.post('/bookings/payments/confirm-sandbox', {
        booking_id: sandboxIntent.booking_id,
        transaction_reference: sandboxIntent.transaction_reference,
        verification_signature: sandboxIntent.verification_signature,
        simulate_outcome: outcome,
      });
      if (outcome === 'success') {
        toast.success(data.message || 'Payment verified! Tickets issued.');
        const idToGo = sandboxIntent.booking_id;
        setSandboxIntent(null);
        navigate(`/bookings/${idToGo}`);
      } else {
        toast.warning('Payment simulated as failed.');
        setSandboxIntent(null);
        navigate(`/bookings/${sandboxIntent.booking_id}`);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setConfirmingPay(false);
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return navigate('/login');
    if (!event) return;
    setSubmittingReview(true);
    try {
      await api.post('/reviews', {
        event_id: event.id,
        rating: reviewRating,
        title: reviewTitle.trim() || null,
        comment: reviewComment.trim(),
      });
      toast.success('Review published! Thank you.');
      setReviewTitle('');
      setReviewComment('');
      fetchEvent();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmittingReview(false);
    }
  };

  const submitReport = async () => {
    if (!event) return;
    try {
      await api.post(`/events/${event.id}/report`, { reason: reportReason });
      toast.success('Event reported to moderators.');
      setReportOpen(false);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner fullScreen label="Loading event details..." />;
  if (!event) return <div className="mx-auto max-w-3xl px-4 py-20 text-center">Event not found.</div>;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-slate-900 shadow-lg">
        <img
          src={resolveAssetUrl(event.banner_url)}
          alt={event.title}
          className="h-[280px] w-full object-cover opacity-85 sm:h-[400px]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full px-3 py-1 text-xs font-bold text-white" style={{ backgroundColor: event.category_color || '#4338CA' }}>
              {event.category_name}
            </span>
            {Boolean(event.has_seating) && (
              <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/90 px-3 py-1 text-xs font-bold text-slate-950">
                <Armchair className="h-3.5 w-3.5" /> Interactive Seating
              </span>
            )}
            {Number(event.avg_rating) > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/95 px-3 py-1 text-xs font-bold text-slate-950">
                <Star className="h-3.5 w-3.5 fill-slate-950" /> {event.avg_rating} ({event.review_count})
              </span>
            )}
          </div>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-white sm:text-4xl lg:text-5xl">
            {event.title}
          </h1>
          <div className="mt-4 flex flex-wrap items-center gap-5 text-sm text-slate-200">
            <span className="inline-flex items-center gap-1.5"><Calendar className="h-4 w-4 text-cyan-400" /> {formatEventDate(event.event_date)}</span>
            <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4 text-cyan-400" /> {formatTime(event.start_time)} – {formatTime(event.end_time)}</span>
            <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-cyan-400" /> {event.venue_name}, {event.city}</span>
          </div>
        </div>
        <div className="absolute right-4 top-4 flex gap-2">
          <button
            onClick={handleToggleWishlist}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-md transition hover:scale-105 dark:bg-slate-900/90 dark:text-white"
            title="Save to wishlist"
          >
            <Heart className={`h-5 w-5 ${wishlisted ? 'fill-rose-500 text-rose-500' : ''}`} />
          </button>
          <button
            onClick={() => setReportOpen(true)}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-md transition hover:scale-105 dark:bg-slate-900/90 dark:text-white"
            title="Report event"
          >
            <Flag className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main layout */}
      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Left details */}
        <div className="space-y-8 lg:col-span-7">
          <div className="card-elevated p-6 sm:p-8">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">About This Event</h2>
            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {event.description}
            </p>
            <div className="mt-6 grid gap-4 border-t border-slate-100 pt-6 sm:grid-cols-2 dark:border-slate-800">
              <div>
                <p className="text-xs font-bold uppercase text-slate-400">Venue Address</p>
                <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-200">{event.address}, {event.city}</p>
                {event.maps_url && (
                  <a href={event.maps_url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-400">
                    Open in Google Maps <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-slate-400">Organizer</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                  {event.organization_name || event.organizer_name}
                  {event.organizer_verified === 'approved' && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                </p>
                <p className="text-xs text-slate-500">{event.contact_email} {event.contact_phone ? `• ${event.contact_phone}` : ''}</p>
              </div>
            </div>
          </div>

          {/* Interactive Seat Selection */}
          {isSeated && (
            <div className="card-elevated p-6 sm:p-8">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">Select Your Seats</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Click available seats below. Reserved seats are held for 10 minutes.</p>
                </div>
                <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                  {selectedSeats.length} selected
                </span>
              </div>
              <SeatMap seats={seats} selectedIds={selectedSeats.map((s) => s.id)} onToggle={toggleSeat} />
            </div>
          )}

          {/* Terms */}
          {event.terms_and_conditions && (
            <div className="card-elevated p-6">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Terms & Entry Guidelines</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{event.terms_and_conditions}</p>
            </div>
          )}

          {/* Reviews */}
          <div className="card-elevated p-6 sm:p-8">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Attendee Reviews ({event.reviews?.length || 0})
            </h2>
            {user && (
              <form onSubmit={submitReview} className="mt-5 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/50">
                <p className="text-xs font-bold uppercase text-slate-500">Leave a Verified Review</p>
                <div className="mt-2 flex gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button key={star} type="button" onClick={() => setReviewRating(star)}>
                      <Star className={`h-5 w-5 ${star <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                    </button>
                  ))}
                </div>
                <input
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  placeholder="Headline (optional)"
                  className="input-field mt-3"
                />
                <textarea
                  rows={2}
                  required
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Share your experience..."
                  className="input-field mt-2"
                />
                <button type="submit" disabled={submittingReview} className="btn-primary mt-3 py-2">
                  {submittingReview ? 'Posting...' : 'Post Review'}
                </button>
              </form>
            )}
            <div className="mt-6 space-y-4">
              {(!event.reviews || event.reviews.length === 0) ? (
                <p className="text-sm text-slate-500">No reviews yet. Be the first attendee to review!</p>
              ) : (
                event.reviews.map((r) => (
                  <div key={r.id} className="border-b border-slate-100 pb-4 last:border-0 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{r.full_name}</span>
                      <div className="flex gap-0.5 text-amber-400">
                        {Array.from({ length: r.rating }).map((_, idx) => <Star key={idx} className="h-3.5 w-3.5 fill-amber-400" />)}
                      </div>
                    </div>
                    {r.title && <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-200">{r.title}</p>}
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{r.comment}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right sticky Booking Box */}
        <div className="lg:col-span-5">
          <div className="card-elevated sticky top-20 p-6 shadow-md">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Ticket className="h-5 w-5 text-indigo-700 dark:text-indigo-400" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Book Tickets</h2>
              </div>
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Instant QR Delivery</span>
            </div>

            {isSeated ? (
              <div className="mt-4 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
                <p className="text-xs font-bold uppercase text-slate-500">Selected Seats</p>
                {selectedSeats.length === 0 ? (
                  <p className="mt-1 text-sm text-slate-500">Click seats on the interactive map to select.</p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedSeats.map((s) => (
                      <span key={s.id} className="rounded-lg bg-indigo-700 px-2.5 py-1 text-xs font-bold text-white">
                        {s.seat_code} ({formatCurrency(s.price)})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {(event.ticket_types || []).map((tt) => {
                  const soldOut = tt.available_quantity <= 0;
                  const qty = qtyMap[tt.id] || 0;
                  return (
                    <div key={tt.id} className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-700">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: tt.color || '#4338CA' }} />
                            <p className="text-sm font-bold text-slate-900 dark:text-white">{tt.name}</p>
                          </div>
                          {tt.description && <p className="mt-0.5 text-xs text-slate-500">{tt.description}</p>}
                          <p className="mt-1 text-sm font-extrabold text-indigo-700 dark:text-indigo-400">
                            {formatCurrency(tt.price)}
                          </p>
                          <p className="text-[11px] text-slate-400">{soldOut ? 'Sold out' : `${tt.available_quantity} remaining`}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={qty <= 0}
                            onClick={() => adjustQty(tt.id, -1, Math.min(tt.max_per_order, tt.available_quantity))}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-6 text-center text-sm font-bold">{qty}</span>
                          <button
                            type="button"
                            disabled={soldOut || qty >= Math.min(tt.max_per_order, tt.available_quantity)}
                            onClick={() => adjustQty(tt.id, 1, Math.min(tt.max_per_order, tt.available_quantity))}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Attendee Info */}
            <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
              <p className="text-xs font-bold uppercase text-slate-500">Attendee Details</p>
              <input value={attendeeName} onChange={(e) => setAttendeeName(e.target.value)} placeholder="Full name" className="input-field" />
              <input type="email" value={attendeeEmail} onChange={(e) => setAttendeeEmail(e.target.value)} placeholder="Email for ticket delivery" className="input-field" />
              <input value={attendeePhone} onChange={(e) => setAttendeePhone(e.target.value)} placeholder="Phone number (optional)" className="input-field" />
            </div>

            {/* Coupon */}
            <div className="mt-4 flex gap-2">
              <div className="relative flex-1">
                <Tag className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Promo code (e.g. WELCOME15)"
                  className="input-field pl-9"
                />
              </div>
              <button type="button" onClick={applyCoupon} className="btn-secondary px-4 py-2">Apply</button>
            </div>

            {/* Payment Method */}
            {estimatedTotal > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-bold uppercase text-slate-500">Payment Mode</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('test_sandbox')}
                    className={`rounded-xl border p-2.5 text-left text-xs font-semibold transition ${paymentMethod === 'test_sandbox' ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300' : 'border-slate-200 dark:border-slate-700'}`}
                  >
                    <CreditCard className="mb-1 h-4 w-4" />
                    Test Sandbox
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('manual_cash')}
                    className={`rounded-xl border p-2.5 text-left text-xs font-semibold transition ${paymentMethod === 'manual_cash' ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300' : 'border-slate-200 dark:border-slate-700'}`}
                  >
                    <Ticket className="mb-1 h-4 w-4" />
                    Cash / Manual
                  </button>
                </div>
              </div>
            )}

            {/* Price Breakdown */}
            <div className="mt-5 space-y-2 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800/60">
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Subtotal ({totalSelectedCount} ticket{totalSelectedCount === 1 ? '' : 's'})</span>
                <span>{formatAmount(ticketSubtotal)}</span>
              </div>
              {couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Discount ({couponApplied})</span>
                  <span>- {formatAmount(couponDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Service Fee (2.5%)</span>
                <span>{formatAmount(estimatedFee)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900 dark:border-slate-700 dark:text-white">
                <span>Total Payable</span>
                <span>{estimatedTotal === 0 && totalSelectedCount > 0 ? 'Free' : formatAmount(estimatedTotal)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleBook}
              disabled={submitting || totalSelectedCount === 0}
              className="btn-primary mt-5 w-full py-3.5 text-base"
            >
              {submitting ? 'Processing Booking...' : estimatedTotal === 0 ? 'Confirm Free Ticket' : 'Proceed to Checkout'}
            </button>

            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Backend-verified pricing & transactional seat locking
            </p>
          </div>
        </div>
      </div>

      {/* Test Sandbox Payment Simulator Modal */}
      <Modal
        open={Boolean(sandboxIntent)}
        onClose={() => setSandboxIntent(null)}
        title="Test / Sandbox Payment Simulator"
        subtitle="Development mode only — no real money is charged"
      >
        {sandboxIntent && (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                This clearly labelled sandbox simulates a payment gateway webhook. Confirmation is validated on the backend via HMAC-SHA256 signature verification. No card numbers or CVVs are collected.
              </span>
            </div>
            <div className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800">
              <div className="flex justify-between"><span className="text-slate-500">Booking Ref</span><strong>{sandboxIntent.booking_reference}</strong></div>
              <div className="flex justify-between"><span className="text-slate-500">Transaction Ref</span><span className="font-mono text-xs">{sandboxIntent.transaction_reference}</span></div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold dark:border-slate-700">
                <span>Amount</span><span>{formatAmount(sandboxIntent.total_amount, sandboxIntent.currency)}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => handleSandboxConfirm('failed')}
                disabled={confirmingPay}
                className="btn-secondary border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/40 dark:text-red-400"
              >
                Simulate Failure
              </button>
              <button
                onClick={() => handleSandboxConfirm('success')}
                disabled={confirmingPay}
                className="btn-primary bg-emerald-600 hover:bg-emerald-700"
              >
                {confirmingPay ? 'Verifying...' : 'Simulate Paid'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Report Modal */}
      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Report Event" maxWidth="max-w-md">
        <label className="label-text">Reason</label>
        <select value={reportReason} onChange={(e) => setReportReason(e.target.value)} className="input-field">
          <option>Misleading information</option>
          <option>Duplicate or spam listing</option>
          <option>Inappropriate content</option>
          <option>Suspicious pricing / scam concern</option>
        </select>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={() => setReportOpen(false)} className="btn-secondary">Cancel</button>
          <button onClick={submitReport} className="btn-primary bg-red-600 hover:bg-red-700">Submit Report</button>
        </div>
      </Modal>
    </div>
  );
}
