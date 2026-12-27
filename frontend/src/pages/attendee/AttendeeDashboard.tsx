import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  Ticket,
  Heart,
  Bell,
  User as UserIcon,
  Calendar,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { api, extractErrorMessage, resolveAssetUrl } from '../../services/api';
import { Booking, EventItem, NotificationItem } from '../../types';
import { formatAmount, formatEventDate } from '../../utils/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { StatCard } from '../../components/StatCard';
import { EmptyState, FormInput, LoadingSpinner, StatusBadge } from '../../components/UI';

export function AttendeeDashboard() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'overview';

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [wishlist, setWishlist] = useState<EventItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    city: user?.city || '',
    bio: user?.bio || '',
    address: user?.address || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [b, w, n] = await Promise.all([
        api.get('/bookings/my-bookings'),
        api.get('/wishlist'),
        api.get('/notifications'),
      ]);
      setBookings(b.data.data.bookings || []);
      setWishlist(w.data.data.events || []);
      setNotifications(n.data.data.notifications || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const setTab = (id: string) => setSearchParams({ tab: id });

  const upcomingCount = bookings.filter(
    (b) => b.booking_status === 'confirmed' && new Date(b.event_date) >= new Date(new Date().toDateString())
  ).length;
  const completedCount = bookings.filter(
    (b) => (b.booking_status === 'confirmed' || b.booking_status === 'completed') && new Date(b.event_date) < new Date(new Date().toDateString())
  ).length;
  const cancelledCount = bookings.filter((b) => b.booking_status === 'cancelled' || b.booking_status === 'refund_requested').length;

  const removeWishlist = async (eventId: number) => {
    try {
      await api.post(`/wishlist/${eventId}`);
      setWishlist((prev) => prev.filter((e) => e.id !== eventId));
      toast.success('Removed from wishlist');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.put('/auth/profile', profileForm);
      await refreshUser();
      toast.success('Profile updated!');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const markAllRead = async () => {
    await api.patch('/notifications/read-all');
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    toast.success('All notifications marked read');
  };

  return (
    <DashboardLayout
      title="Attendee Dashboard"
      roleLabel="Attendee"
      activeTab={activeTab}
      onSelectTab={setTab}
      items={[
        { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
        { id: 'bookings', label: 'My Bookings & QR', icon: <Ticket className="h-4 w-4" /> },
        { id: 'wishlist', label: 'Saved Wishlist', icon: <Heart className="h-4 w-4" /> },
        { id: 'notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" />, badge: notifications.filter((n) => !n.is_read).length },
        { id: 'profile', label: 'My Profile', icon: <UserIcon className="h-4 w-4" /> },
      ]}
    >
      {loading ? (
        <LoadingSpinner />
      ) : (
        <>
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard title="Total Bookings" value={bookings.length} icon={<Ticket className="h-5 w-5" />} accent="indigo" />
                <StatCard title="Upcoming Events" value={upcomingCount} icon={<Calendar className="h-5 w-5" />} accent="cyan" />
                <StatCard title="Completed" value={completedCount} icon={<CheckCircle2 className="h-5 w-5" />} accent="emerald" />
                <StatCard title="Cancelled" value={cancelledCount} icon={<XCircle className="h-5 w-5" />} accent="rose" />
              </div>

              <div className="card-elevated p-6">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">Recent Bookings</h2>
                  <button onClick={() => setTab('bookings')} className="text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-400">
                    View all
                  </button>
                </div>
                {bookings.length === 0 ? (
                  <EmptyState
                    icon={<Ticket className="h-6 w-6" />}
                    title="No bookings yet"
                    description="Explore upcoming events and grab your first QR ticket."
                    action={<Link to="/events" className="btn-primary">Browse Events</Link>}
                  />
                ) : (
                  <div className="space-y-3">
                    {bookings.slice(0, 5).map((b) => (
                      <Link
                        key={b.id}
                        to={`/bookings/${b.id}`}
                        className="flex flex-col gap-3 rounded-xl border border-slate-100 p-4 transition hover:border-indigo-300 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:hover:border-indigo-600"
                      >
                        <div className="flex items-center gap-3.5">
                          <img src={resolveAssetUrl(b.banner_url)} alt="" className="h-14 w-20 rounded-xl object-cover" />
                          <div>
                            <p className="font-bold text-slate-900 dark:text-white">{b.event_title}</p>
                            <p className="text-xs text-slate-500">
                              {b.booking_reference} • {formatEventDate(b.event_date)} • {b.total_quantity} ticket(s)
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <StatusBadge status={b.booking_status} />
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white">{formatAmount(b.total_amount, b.currency)}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'bookings' && (
            <div className="space-y-4">
              {bookings.length === 0 ? (
                <EmptyState
                  icon={<Ticket className="h-7 w-7" />}
                  title="No bookings found"
                  description="When you book tickets, your QR codes and PDF downloads will appear here."
                  action={<Link to="/events" className="btn-primary">Explore Events</Link>}
                />
              ) : (
                bookings.map((b) => (
                  <div key={b.id} className="card-elevated flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-4">
                      <img src={resolveAssetUrl(b.banner_url)} alt="" className="h-20 w-28 rounded-xl object-cover shrink-0" />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={b.booking_status} />
                          <StatusBadge status={b.payment_status} />
                        </div>
                        <h3 className="mt-1.5 text-base font-bold text-slate-900 dark:text-white">{b.event_title}</h3>
                        <p className="text-xs text-slate-500">
                          Ref: <span className="font-mono font-semibold">{b.booking_reference}</span> • {formatEventDate(b.event_date)} • {b.venue_name}, {b.city}
                        </p>
                        <p className="mt-1 text-sm font-extrabold text-indigo-700 dark:text-indigo-400">
                          {b.total_quantity} ticket(s) — {formatAmount(b.total_amount, b.currency)}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Link to={`/bookings/${b.id}`} className="btn-primary py-2 text-xs">
                        View QR & PDF <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'wishlist' && (
            wishlist.length === 0 ? (
              <EmptyState
                icon={<Heart className="h-7 w-7" />}
                title="Your wishlist is empty"
                description="Save events you're interested in so you can book them easily later."
                action={<Link to="/events" className="btn-primary">Discover Events</Link>}
              />
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {wishlist.map((ev) => (
                  <div key={ev.id} className="card-elevated overflow-hidden">
                    <img src={resolveAssetUrl(ev.banner_url)} alt={ev.title} className="h-40 w-full object-cover" />
                    <div className="p-4">
                      <h3 className="font-bold text-slate-900 dark:text-white">{ev.title}</h3>
                      <p className="mt-1 text-xs text-slate-500">{formatEventDate(ev.event_date)} • {ev.city}</p>
                      <div className="mt-4 flex gap-2">
                        <Link to={`/events/${ev.slug || ev.id}`} className="btn-primary flex-1 py-2 text-xs">Book Now</Link>
                        <button onClick={() => removeWishlist(ev.id)} className="btn-secondary px-3 py-2 text-red-600"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {activeTab === 'notifications' && (
            <div className="card-elevated p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Notifications</h2>
                <button onClick={markAllRead} className="text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-400">Mark all read</button>
              </div>
              {notifications.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">No notifications yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {notifications.map((n) => (
                    <div key={n.id} className={`py-3.5 ${!n.is_read ? 'bg-indigo-50/40 -mx-3 px-3 rounded-xl dark:bg-indigo-500/10' : ''}`}>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{n.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="card-elevated max-w-2xl space-y-4 p-6">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Profile Settings</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormInput label="Full Name" value={profileForm.full_name} onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })} />
                <FormInput label="Phone" value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormInput label="City" value={profileForm.city} onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })} />
                <FormInput label="Address" value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} />
              </div>
              <div>
                <label className="label-text">Bio</label>
                <textarea rows={3} value={profileForm.bio} onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })} className="input-field" />
              </div>
              <button type="submit" disabled={savingProfile} className="btn-primary">
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          )}
        </>
      )}
    </DashboardLayout>
  );
}
