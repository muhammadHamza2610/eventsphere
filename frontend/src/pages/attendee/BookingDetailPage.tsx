import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, MapPin, Download, XCircle, Printer, CheckCircle2, CreditCard } from 'lucide-react';
import { api, API_URL, extractErrorMessage } from '../../services/api';
import { Booking, Ticket } from '../../types';
import { formatAmount, formatEventDate, formatTime } from '../../utils/format';
import { useToast } from '../../context/ToastContext';
import { ConfirmationDialog, LoadingSpinner, StatusBadge } from '../../components/UI';

export function BookingDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [paying, setPaying] = useState(false);

  const fetchBooking = useCallback(async () => {
    try {
      const { data } = await api.get(`/bookings/${id}`);
      setBooking(data.data.booking);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    fetchBooking();
  }, [fetchBooking]);

  const handleDownloadPdf = (ticket: Ticket) => {
    const token = localStorage.getItem('es_token');
    const url = `${API_URL}/tickets/${ticket.id}/pdf?token=${encodeURIComponent(token || '')}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCancel = async () => {
    if (!booking) return;
    setCancelling(true);
    try {
      const { data } = await api.post(`/bookings/${booking.id}/cancel`, {
        reason: 'Requested by attendee from dashboard',
        request_refund: booking.payment_status === 'paid' && booking.total_amount > 0,
      });
      toast.success(data.message);
      setCancelOpen(false);
      fetchBooking();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  const handleRetrySandbox = async () => {
    if (!booking || !booking.payments?.[0]) return;
    const p = booking.payments[0];
    if (!p.verification_signature) return;
    setPaying(true);
    try {
      const { data } = await api.post('/bookings/payments/confirm-sandbox', {
        booking_id: booking.id,
        transaction_reference: p.transaction_reference,
        verification_signature: p.verification_signature,
        simulate_outcome: 'success',
      });
      toast.success(data.message);
      fetchBooking();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setPaying(false);
    }
  };

  if (loading) return <LoadingSpinner fullScreen />;
  if (!booking) return <div className="py-20 text-center">Booking not found.</div>;

  const canCancel = !['cancelled', 'refund_requested'].includes(booking.booking_status) && !(booking.tickets || []).some((t) => t.status === 'used');

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <Link to="/dashboard?tab=bookings" className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:underline dark:text-indigo-400">
        <ArrowLeft className="h-4 w-4" /> Back to My Bookings
      </Link>

      <div className="card-elevated mt-5 p-6 sm:p-8">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-6 sm:flex-row sm:items-start sm:justify-between dark:border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={booking.booking_status} />
              <StatusBadge status={booking.payment_status} />
            </div>
            <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 dark:text-white">{booking.event_title}</h1>
            <p className="mt-1 font-mono text-xs text-slate-500">Booking Ref: {booking.booking_reference}</p>
            <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5 text-indigo-600" /> {formatEventDate(booking.event_date)} • {formatTime(booking.start_time)}</span>
              <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-indigo-600" /> {booking.venue_name}, {booking.city}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {booking.payment_status !== 'paid' && booking.payment_method === 'test_sandbox' && booking.booking_status !== 'cancelled' && (
              <button onClick={handleRetrySandbox} disabled={paying} className="btn-primary bg-emerald-600 hover:bg-emerald-700 py-2 text-xs">
                <CreditCard className="h-3.5 w-3.5" /> {paying ? 'Verifying...' : 'Complete Sandbox Payment'}
              </button>
            )}
            <button onClick={() => window.print()} className="btn-secondary py-2 text-xs">
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
            {canCancel && (
              <button onClick={() => setCancelOpen(true)} className="btn-secondary border-red-200 py-2 text-xs text-red-600 hover:bg-red-50 dark:border-red-500/40 dark:text-red-400">
                <XCircle className="h-3.5 w-3.5" /> Cancel Booking
              </button>
            )}
          </div>
        </div>

        {/* Summary */}
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800/60">
            <p className="mb-2 text-xs font-bold uppercase text-slate-400">Attendee Information</p>
            <p className="font-bold text-slate-900 dark:text-white">{booking.attendee_name}</p>
            <p className="text-slate-500">{booking.attendee_email}</p>
            {booking.attendee_phone && <p className="text-slate-500">{booking.attendee_phone}</p>}
          </div>
          <div className="rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800/60 space-y-1.5">
            <p className="mb-2 text-xs font-bold uppercase text-slate-400">Payment Summary</p>
            <div className="flex justify-between"><span>Subtotal</span><span>{formatAmount(booking.subtotal, booking.currency)}</span></div>
            {booking.discount_amount > 0 && <div className="flex justify-between text-emerald-600"><span>Discount</span><span>- {formatAmount(booking.discount_amount, booking.currency)}</span></div>}
            <div className="flex justify-between"><span>Service Fee</span><span>{formatAmount(booking.service_fee, booking.currency)}</span></div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5 font-extrabold dark:border-slate-700"><span>Total</span><span>{formatAmount(booking.total_amount, booking.currency)}</span></div>
          </div>
        </div>

        {/* QR Tickets */}
        <div className="mt-8">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Your Digital QR Tickets ({booking.tickets?.length || 0})
          </h2>
          {(!booking.tickets || booking.tickets.length === 0) ? (
            <div className="mt-4 rounded-xl border border-dashed border-amber-300 bg-amber-50 p-6 text-center text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
              QR tickets will be issued once payment is verified.
            </div>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {booking.tickets.map((t) => (
                <div key={t.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex items-center justify-between bg-gradient-to-r from-indigo-700 to-blue-600 px-4 py-3 text-white">
                    <div>
                      <p className="text-xs font-medium text-indigo-100">{t.ticket_type_name}</p>
                      <p className="font-mono text-sm font-bold">{t.ticket_code}</p>
                    </div>
                    <StatusBadge status={t.status} />
                  </div>
                  <div className="flex items-center gap-4 p-4">
                    {t.qr_data_url && (
                      <img src={t.qr_data_url} alt={t.ticket_code} className="h-28 w-28 shrink-0 rounded-xl border border-slate-200 bg-white p-1" />
                    )}
                    <div className="min-w-0 flex-1 space-y-1 text-xs">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{t.attendee_name}</p>
                      <p className="text-slate-500">Seat: <strong className="text-slate-800 dark:text-slate-200">{t.seat_code || 'General Admission'}</strong></p>
                      {t.checked_in_at && (
                        <p className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Checked in
                        </p>
                      )}
                      <div className="pt-2">
                        <button onClick={() => handleDownloadPdf(t)} className="btn-secondary w-full py-1.5 text-xs">
                          <Download className="h-3.5 w-3.5" /> Download PDF
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmationDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={handleCancel}
        loading={cancelling}
        danger
        title="Cancel Booking"
        message={
          booking.payment_status === 'paid' && booking.total_amount > 0
            ? 'Are you sure you want to cancel this booking? A refund request will be created for administrator review and your seats/tickets will be released.'
            : 'Are you sure you want to cancel this booking? Reserved seats will be released immediately.'
        }
        confirmLabel="Yes, Cancel Booking"
      />
    </div>
  );
}
