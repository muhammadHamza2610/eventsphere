import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarPlus,
  Calendar,
  Users,
  BarChart3,
  Download,
  Copy,
  Trash2,
  Send,
  Plus,
  QrCode,
  DollarSign,
  Ticket,
  Upload,
  CheckCircle2,
  EyeOff,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Link } from 'react-router-dom';
import { api, API_URL, extractErrorMessage, resolveAssetUrl } from '../../services/api';
import { Category, EventItem } from '../../types';
import { formatAmount, formatEventDate } from '../../utils/format';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { StatCard } from '../../components/StatCard';
import { DataTable } from '../../components/DataTable';
import { FormInput, LoadingSpinner, Modal, SearchBar, StatusBadge } from '../../components/UI';

const CHART_COLORS = ['#4338CA', '#2563EB', '#06B6D4', '#16A34A', '#F59E0B', '#9333EA'];

interface TicketDraft {
  name: string;
  price: number;
  quantity: number;
  description: string;
  color: string;
}

export function OrganizerDashboard() {
  const { socket } = useSocket();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'overview';
  const setTab = (t: string) => setSearchParams({ tab: t });

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [events, setEvents] = useState<EventItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [recentBookings, setRecentBookings] = useState<Array<Record<string, unknown>>>([]);
  const [attendees, setAttendees] = useState<Array<Record<string, unknown>>>([]);
  const [analytics, setAnalytics] = useState<{
    daily_sales: Array<Record<string, unknown>>;
    monthly_revenue: Array<Record<string, unknown>>;
    category_performance: Array<Record<string, unknown>>;
    event_revenue: Array<Record<string, unknown>>;
  }>({ daily_sales: [], monthly_revenue: [], category_performance: [], event_revenue: [] });
  const [attSearch, setAttSearch] = useState('');

  // Create event modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [bannerFileUploading, setBannerFileUploading] = useState(false);
  const [eventForm, setEventForm] = useState({
    title: '',
    category_id: '1',
    short_description: '',
    description: '',
    banner_url: '/uploads/events/tech-summit.jpg',
    event_date: new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10),
    start_time: '10:00',
    end_time: '17:00',
    venue_name: '',
    address: '',
    city: 'Lahore',
    capacity: 200,
    has_seating: false,
    seat_rows: 6,
    seat_cols: 10,
    terms_and_conditions: 'Please present your valid QR code ticket at the gate.',
    status: 'pending_approval',
  });
  const [ticketDrafts, setTicketDrafts] = useState<TicketDraft[]>([
    { name: 'General Admission', price: 1500, quantity: 150, description: 'Standard entry access', color: '#2563EB' },
    { name: 'VIP', price: 4500, quantity: 50, description: 'Priority front-row access & lounge', color: '#4338CA' },
  ]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dash, evs, cats, ana, att] = await Promise.all([
        api.get('/organizer/dashboard'),
        api.get('/organizer/events'),
        api.get('/events/categories'),
        api.get('/organizer/analytics'),
        api.get('/organizer/attendees', { params: { q: attSearch || undefined } }),
      ]);
      setStats(dash.data.data.stats || {});
      setRecentBookings(dash.data.data.recent_bookings || []);
      setEvents(evs.data.data.events || []);
      setCategories(cats.data.data.categories || []);
      setAnalytics(ana.data.data || { daily_sales: [], monthly_revenue: [], category_performance: [], event_revenue: [] });
      setAttendees(att.data.data.attendees || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [attSearch, toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Real-time sales & check-in refresh
  useEffect(() => {
    if (!socket) return;
    const onSale = () => {
      toast.success('Live sale received! Refreshing stats...');
      loadAll();
    };
    socket.on('sales:updated', onSale);
    return () => {
      socket.off('sales:updated', onSale);
    };
  }, [socket, loadAll, toast]);

  const handleBannerUpload = async (file?: File) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('banner', file);
    setBannerFileUploading(true);
    try {
      const { data } = await api.post('/events/upload-banner', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setEventForm((f) => ({ ...f, banner_url: data.data.url }));
      toast.success('Banner uploaded!');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setBannerFileUploading(false);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await api.post('/events', {
        ...eventForm,
        category_id: Number(eventForm.category_id),
        capacity: Number(eventForm.capacity),
        ticket_types: ticketDrafts.map((t) => ({ ...t, price: Number(t.price), quantity: Number(t.quantity) })),
      });
      toast.success('Event created and submitted!');
      setCreateOpen(false);
      loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const updateStatus = async (eventId: number, status: string) => {
    try {
      await api.patch(`/events/${eventId}/status`, { status });
      toast.success(`Event marked as ${status.replace('_', ' ')}`);
      loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const duplicateEvent = async (eventId: number) => {
    try {
      await api.post(`/events/${eventId}/duplicate`);
      toast.success('Event duplicated as draft!');
      loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const deleteEvent = async (eventId: number) => {
    try {
      await api.delete(`/events/${eventId}`);
      toast.success('Event deleted');
      loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const confirmCash = async (bookingId: number) => {
    try {
      await api.post(`/bookings/${bookingId}/confirm-cash`);
      toast.success('Cash payment confirmed & QR tickets issued');
      loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const exportCsv = () => {
    const token = localStorage.getItem('es_token');
    fetch(`${API_URL}/organizer/attendees/export`, {
      headers: { Authorization: `Bearer ${token || ''}` },
    })
      .then((res) => res.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'eventsphere-attendees.csv';
        a.click();
        URL.revokeObjectURL(url);
      })
      .catch(() => toast.error('CSV export failed'));
  };

  return (
    <DashboardLayout
      title="Organizer Console"
      roleLabel="Event Organizer"
      activeTab={activeTab}
      onSelectTab={setTab}
      items={[
        { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
        { id: 'events', label: 'My Events', icon: <Calendar className="h-4 w-4" /> },
        { id: 'attendees', label: 'Attendees & Sales', icon: <Users className="h-4 w-4" /> },
        { id: 'analytics', label: 'Revenue Analytics', icon: <BarChart3 className="h-4 w-4" /> },
      ]}
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">Live updates enabled via Socket.IO</p>
        <div className="flex gap-2">
          <Link to="/scanner" className="btn-secondary py-2 text-xs"><QrCode className="h-4 w-4" /> Open Scanner</Link>
          <button onClick={() => setCreateOpen(true)} className="btn-primary py-2 text-xs">
            <CalendarPlus className="h-4 w-4" /> Create Event
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : (
        <>
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard title="Total Events" value={stats.total_events || 0} subtitle={`${stats.active_events || 0} published`} icon={<Calendar className="h-5 w-5" />} accent="indigo" />
                <StatCard title="Tickets Sold" value={stats.total_tickets_sold || 0} icon={<Ticket className="h-5 w-5" />} accent="cyan" />
                <StatCard title="Total Revenue" value={formatAmount(stats.total_revenue || 0)} icon={<DollarSign className="h-5 w-5" />} accent="emerald" />
                <StatCard title="Total Attendees" value={stats.total_attendees || 0} icon={<Users className="h-5 w-5" />} accent="blue" />
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <div className="card-elevated p-6 lg:col-span-7">
                  <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white">Revenue by Event</h2>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.event_revenue || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="title" tick={{ fontSize: 11 }} tickFormatter={(v: string) => v.slice(0, 12)} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="revenue" fill="#4338CA" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="card-elevated p-6 lg:col-span-5">
                  <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white">Recent Orders</h2>
                  <div className="space-y-3">
                    {recentBookings.slice(0, 6).map((b, i) => (
                      <div key={i} className="flex items-center justify-between border-b border-slate-100 pb-2.5 last:border-0 text-xs dark:border-slate-800">
                        <div className="min-w-0">
                          <p className="truncate font-bold text-slate-900 dark:text-white">{String(b.attendee_name)}</p>
                          <p className="truncate text-slate-500">{String(b.event_title)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-emerald-600">{formatAmount(Number(b.total_amount), String(b.currency))}</p>
                          <StatusBadge status={String(b.payment_status)} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'events' && (
            <DataTable
              rows={events}
              columns={[
                {
                  key: 'title',
                  label: 'Event',
                  render: (ev) => (
                    <div className="flex items-center gap-3">
                      <img src={resolveAssetUrl(ev.banner_url)} alt="" className="h-11 w-16 rounded-lg object-cover" />
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{ev.title}</p>
                        <p className="text-xs text-slate-500">{ev.city} • {formatEventDate(ev.event_date, 'MMM d, yyyy')}</p>
                      </div>
                    </div>
                  ),
                },
                { key: 'status', label: 'Status', render: (ev) => <StatusBadge status={ev.status} /> },
                { key: 'sold', label: 'Sold / Left', render: (ev) => <span className="font-semibold">{ev.tickets_sold ?? 0} / {ev.available_tickets ?? 0}</span> },
                { key: 'rev', label: 'Revenue', render: (ev) => <span className="font-bold">{formatAmount(ev.revenue)}</span> },
                {
                  key: 'actions',
                  label: 'Actions',
                  render: (ev) => (
                    <div className="flex flex-wrap gap-1.5">
                      {ev.status === 'draft' && (
                        <button onClick={() => updateStatus(ev.id, 'pending_approval')} className="rounded-lg bg-indigo-50 p-1.5 text-indigo-700 hover:bg-indigo-100" title="Submit for Approval">
                          <Send className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {ev.status === 'published' && (
                        <button onClick={() => updateStatus(ev.id, 'unpublished')} className="rounded-lg bg-amber-50 p-1.5 text-amber-700 hover:bg-amber-100" title="Unpublish">
                          <EyeOff className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button onClick={() => duplicateEvent(ev.id)} className="rounded-lg bg-slate-100 p-1.5 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300" title="Duplicate">
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      {ev.status === 'draft' && (
                        <button onClick={() => deleteEvent(ev.id)} className="rounded-lg bg-red-50 p-1.5 text-red-600 hover:bg-red-100" title="Delete Draft">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'attendees' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SearchBar value={attSearch} onChange={setAttSearch} placeholder="Search attendee, email, or booking ref..." className="w-full max-w-sm" />
                <button onClick={exportCsv} className="btn-secondary py-2 text-xs">
                  <Download className="h-4 w-4" /> Export CSV
                </button>
              </div>
              <DataTable
                rows={attendees as Array<{ id: number } & Record<string, unknown>>}
                columns={[
                  { key: 'ref', label: 'Ref', render: (r) => <span className="font-mono text-xs font-bold">{String(r.booking_reference)}</span> },
                  {
                    key: 'att',
                    label: 'Attendee',
                    render: (r) => (
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">{String(r.attendee_name)}</p>
                        <p className="text-xs text-slate-500">{String(r.attendee_email)}</p>
                      </div>
                    ),
                  },
                  { key: 'ev', label: 'Event', render: (r) => <span className="text-xs">{String(r.event_title)}</span> },
                  { key: 'qty', label: 'Qty', render: (r) => String(r.total_quantity) },
                  { key: 'amt', label: 'Total', render: (r) => <strong>{formatAmount(Number(r.total_amount), String(r.currency))}</strong> },
                  { key: 'pay', label: 'Payment', render: (r) => <StatusBadge status={String(r.payment_status)} /> },
                  {
                    key: 'act',
                    label: 'Action',
                    render: (r) =>
                      r.payment_method === 'manual_cash' && r.payment_status === 'pending' ? (
                        <button onClick={() => confirmCash(Number(r.id))} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700">
                          <CheckCircle2 className="h-3 w-3" /> Confirm Cash
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">{String(r.checked_in_tickets || 0)}/{String(r.total_quantity)} checked in</span>
                      ),
                  },
                ]}
              />
            </div>
          )}

          {activeTab === 'analytics' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="card-elevated p-6">
                <h3 className="mb-4 text-base font-bold text-slate-900 dark:text-white">Daily Ticket Sales (30 Days)</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={analytics.daily_sales || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Area type="monotone" dataKey="revenue" stroke="#4338CA" fill="#4338CA" fillOpacity={0.2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="card-elevated p-6">
                <h3 className="mb-4 text-base font-bold text-slate-900 dark:text-white">Monthly Revenue Trend</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.monthly_revenue || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="revenue" fill="#06B6D4" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="card-elevated p-6 lg:col-span-2">
                <h3 className="mb-4 text-base font-bold text-slate-900 dark:text-white">Ticket Category Performance</h3>
                <div className="grid gap-6 md:grid-cols-2 items-center">
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={analytics.category_performance || []} dataKey="revenue" nameKey="ticket_type" outerRadius={90} label>
                          {(analytics.category_performance || []).map((_, idx) => (
                            <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-2.5">
                    {(analytics.category_performance || []).map((c, idx) => (
                      <div key={idx} className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5 text-sm dark:bg-slate-800/60">
                        <span className="flex items-center gap-2 font-semibold">
                          <span className="h-3 w-3 rounded-full" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                          {String(c.ticket_type)}
                        </span>
                        <span className="text-xs text-slate-500">{String(c.sold)} sold • <strong className="text-slate-900 dark:text-white">{formatAmount(Number(c.revenue))}</strong></span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Create Event Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create New Event" subtitle="Configure venue, seating, and ticket categories" maxWidth="max-w-3xl">
        <form onSubmit={handleCreateEvent} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormInput label="Event Title" required value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} placeholder="e.g. Lahore Tech Summit 2027" />
            <div>
              <label className="label-text">Category</label>
              <select value={eventForm.category_id} onChange={(e) => setEventForm({ ...eventForm, category_id: e.target.value })} className="input-field">
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="label-text">Event Description</label>
            <textarea required minLength={20} rows={3} value={eventForm.description} onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })} className="input-field" placeholder="Describe the schedule, speakers, and highlights..." />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormInput label="Event Date" type="date" required value={eventForm.event_date} onChange={(e) => setEventForm({ ...eventForm, event_date: e.target.value })} />
            <FormInput label="Start Time" type="time" required value={eventForm.start_time} onChange={(e) => setEventForm({ ...eventForm, start_time: e.target.value })} />
            <FormInput label="End Time" type="time" required value={eventForm.end_time} onChange={(e) => setEventForm({ ...eventForm, end_time: e.target.value })} />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormInput label="Venue Name" required value={eventForm.venue_name} onChange={(e) => setEventForm({ ...eventForm, venue_name: e.target.value })} />
            <FormInput label="City" required value={eventForm.city} onChange={(e) => setEventForm({ ...eventForm, city: e.target.value })} />
            <FormInput label="Total Capacity" type="number" required min={10} value={eventForm.capacity} onChange={(e) => setEventForm({ ...eventForm, capacity: Number(e.target.value) })} />
          </div>

          <FormInput label="Complete Address" required value={eventForm.address} onChange={(e) => setEventForm({ ...eventForm, address: e.target.value })} />

          <div className="flex flex-wrap items-center gap-4 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={eventForm.has_seating} onChange={(e) => setEventForm({ ...eventForm, has_seating: e.target.checked })} className="rounded" />
              Enable Interactive Seat Selection
            </label>
            {eventForm.has_seating && (
              <div className="flex items-center gap-3 text-xs">
                <label>Rows: <input type="number" min={2} max={15} value={eventForm.seat_rows} onChange={(e) => setEventForm({ ...eventForm, seat_rows: Number(e.target.value) })} className="input-field inline w-16 py-1" /></label>
                <label>Cols: <input type="number" min={4} max={20} value={eventForm.seat_cols} onChange={(e) => setEventForm({ ...eventForm, seat_cols: Number(e.target.value) })} className="input-field inline w-16 py-1" /></label>
              </div>
            )}
          </div>

          {/* Banner Upload */}
          <div className="flex items-center gap-3">
            <img src={resolveAssetUrl(eventForm.banner_url)} alt="" className="h-14 w-24 rounded-xl object-cover border border-slate-200" />
            <label className="btn-secondary cursor-pointer py-2 text-xs">
              <Upload className="h-4 w-4" /> {bannerFileUploading ? 'Uploading...' : 'Upload Banner Image'}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleBannerUpload(e.target.files?.[0])} />
            </label>
          </div>

          {/* Ticket Tiers */}
          <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <label className="label-text mb-0">Ticket Categories</label>
              <button
                type="button"
                onClick={() => setTicketDrafts((d) => [...d, { name: 'Early Bird', price: 1000, quantity: 50, description: '', color: '#06B6D4' }])}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" /> Add Tier
              </button>
            </div>
            {ticketDrafts.map((t, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <input value={t.name} onChange={(e) => setTicketDrafts((d) => d.map((item, i) => i === idx ? { ...item, name: e.target.value } : item))} placeholder="Tier name" className="input-field col-span-5" />
                <input type="number" min={0} value={t.price} onChange={(e) => setTicketDrafts((d) => d.map((item, i) => i === idx ? { ...item, price: Number(e.target.value) } : item))} placeholder="Price (PKR)" className="input-field col-span-3" />
                <input type="number" min={1} value={t.quantity} onChange={(e) => setTicketDrafts((d) => d.map((item, i) => i === idx ? { ...item, quantity: Number(e.target.value) } : item))} placeholder="Qty" className="input-field col-span-3" />
                {ticketDrafts.length > 1 && (
                  <button type="button" onClick={() => setTicketDrafts((d) => d.filter((_, i) => i !== idx))} className="col-span-1 text-red-500">✕</button>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={creating} className="btn-primary">
              {creating ? 'Creating...' : 'Create & Submit Event'}
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
