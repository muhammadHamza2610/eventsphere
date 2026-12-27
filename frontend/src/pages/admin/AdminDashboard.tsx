import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  Ticket,
  RotateCcw,
  Star,
  Settings,
  ShieldAlert,
  Check,
  X,
  DollarSign,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { api, extractErrorMessage } from '../../services/api';
import { formatAmount, formatEventDate } from '../../utils/format';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { StatCard } from '../../components/StatCard';
import { DataTable } from '../../components/DataTable';
import { FormInput, LoadingSpinner, StatusBadge } from '../../components/UI';

export function AdminDashboard() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'overview';
  const setTab = (t: string) => setSearchParams({ tab: t });

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [revenueTrend, setRevenueTrend] = useState<Array<Record<string, unknown>>>([]);
  const [users, setUsers] = useState<Array<{ id: number } & Record<string, unknown>>>([]);
  const [events, setEvents] = useState<Array<{ id: number } & Record<string, unknown>>>([]);
  const [bookings, setBookings] = useState<Array<{ id: number } & Record<string, unknown>>>([]);
  const [refunds, setRefunds] = useState<Array<{ id: number } & Record<string, unknown>>>([]);
  const [reviews, setReviews] = useState<Array<{ id: number } & Record<string, unknown>>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<{ id: number } & Record<string, unknown>>>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [d, u, e, b, rf, rv, al, st] = await Promise.all([
        api.get('/admin/dashboard'),
        api.get('/admin/users'),
        api.get('/admin/events'),
        api.get('/admin/bookings'),
        api.get('/admin/refunds'),
        api.get('/admin/reviews'),
        api.get('/admin/audit-logs'),
        api.get('/admin/settings'),
      ]);
      setStats(d.data.data.stats || {});
      setRevenueTrend(d.data.data.revenue_trend || []);
      setUsers(u.data.data.users || []);
      setEvents(e.data.data.events || []);
      setBookings(b.data.data.bookings || []);
      setRefunds(rf.data.data.refunds || []);
      setReviews(rv.data.data.reviews || []);
      setAuditLogs(al.data.data.logs || []);
      setSettings(st.data.data.settings || {});
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const moderateEvent = async (id: number, action: string, extra?: Record<string, unknown>) => {
    try {
      await api.patch(`/admin/events/${id}/approve`, { action, ...extra });
      toast.success(`Event ${action}`);
      loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const updateUser = async (id: number, payload: Record<string, unknown>) => {
    try {
      await api.patch(`/admin/users/${id}/status`, payload);
      toast.success('User updated');
      loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleRefund = async (id: number, action: 'processed' | 'rejected') => {
    try {
      await api.patch(`/admin/refunds/${id}`, { action });
      toast.success(`Refund ${action}`);
      loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const modReview = async (id: number, status: string) => {
    try {
      await api.patch(`/admin/reviews/${id}`, { status });
      toast.success('Review moderated');
      loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.put('/admin/settings', settings);
      toast.success('Platform settings saved!');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <DashboardLayout
      title="Super Admin Console"
      roleLabel="Super Admin"
      activeTab={activeTab}
      onSelectTab={setTab}
      items={[
        { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
        { id: 'events', label: 'Event Approvals', icon: <CalendarCheck className="h-4 w-4" />, badge: stats.pending_approvals },
        { id: 'users', label: 'Users & Organizers', icon: <Users className="h-4 w-4" /> },
        { id: 'bookings', label: 'Bookings', icon: <Ticket className="h-4 w-4" /> },
        { id: 'refunds', label: 'Refund Requests', icon: <RotateCcw className="h-4 w-4" />, badge: stats.pending_refunds },
        { id: 'reviews', label: 'Reviews', icon: <Star className="h-4 w-4" /> },
        { id: 'audit', label: 'Audit Logs', icon: <ShieldAlert className="h-4 w-4" /> },
        { id: 'settings', label: 'Platform Settings', icon: <Settings className="h-4 w-4" /> },
      ]}
    >
      {loading ? (
        <LoadingSpinner />
      ) : (
        <>
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard title="Total Users" value={stats.total_users || 0} subtitle={`${stats.total_organizers || 0} organizers`} icon={<Users className="h-5 w-5" />} accent="indigo" />
                <StatCard title="Total Events" value={stats.total_events || 0} subtitle={`${stats.pending_approvals || 0} pending approval`} icon={<CalendarCheck className="h-5 w-5" />} accent="blue" />
                <StatCard title="Tickets Sold" value={stats.total_tickets_sold || 0} subtitle={`${stats.total_bookings || 0} bookings`} icon={<Ticket className="h-5 w-5" />} accent="cyan" />
                <StatCard title="Platform Revenue" value={formatAmount(stats.total_revenue || 0)} icon={<DollarSign className="h-5 w-5" />} accent="emerald" />
              </div>

              <div className="card-elevated p-6">
                <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white">Platform Revenue Trend</h2>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={revenueTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="revenue" fill="#4338CA" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'events' && (
            <DataTable
              rows={events}
              columns={[
                {
                  key: 'ev',
                  label: 'Event',
                  render: (e) => (
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{String(e.title)}</p>
                      <p className="text-xs text-slate-500">{String(e.city)} • {formatEventDate(String(e.event_date), 'MMM d, yyyy')} • By {String(e.organizer_name)}</p>
                    </div>
                  ),
                },
                { key: 'st', label: 'Status', render: (e) => <StatusBadge status={String(e.status)} /> },
                { key: 'sold', label: 'Tickets Sold', render: (e) => String(e.tickets_sold ?? 0) },
                { key: 'rev', label: 'Revenue', render: (e) => formatAmount(Number(e.revenue || 0)) },
                {
                  key: 'act',
                  label: 'Moderation',
                  render: (e) => (
                    <div className="flex flex-wrap gap-1.5">
                      {e.status !== 'published' && (
                        <button onClick={() => moderateEvent(e.id, 'approved')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700">
                          <Check className="h-3 w-3" /> Approve
                        </button>
                      )}
                      {e.status === 'pending_approval' && (
                        <button onClick={() => moderateEvent(e.id, 'rejected')} className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700">
                          <X className="h-3 w-3" /> Reject
                        </button>
                      )}
                      <button
                        onClick={() => moderateEvent(e.id, 'feature_toggle', { is_featured: !e.is_featured })}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${e.is_featured ? 'bg-amber-400 text-slate-950' : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'}`}
                      >
                        {e.is_featured ? 'Featured' : 'Feature'}
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'users' && (
            <DataTable
              rows={users}
              columns={[
                {
                  key: 'u',
                  label: 'User',
                  render: (u) => (
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{String(u.full_name)}</p>
                      <p className="text-xs text-slate-500">{String(u.email)}</p>
                    </div>
                  ),
                },
                {
                  key: 'role',
                  label: 'Role',
                  render: (u) => (
                    <select
                      value={String(u.role)}
                      onChange={(e) => updateUser(u.id, { role: e.target.value })}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value="attendee">attendee</option>
                      <option value="organizer">organizer</option>
                      <option value="staff">staff</option>
                      <option value="super_admin">super_admin</option>
                    </select>
                  ),
                },
                { key: 'status', label: 'Status', render: (u) => <StatusBadge status={String(u.status)} /> },
                { key: 'org', label: 'Organizer Status', render: (u) => (u.verification_status ? <StatusBadge status={String(u.verification_status)} /> : <span className="text-xs text-slate-400">—</span>) },
                {
                  key: 'act',
                  label: 'Actions',
                  render: (u) => (
                    <div className="flex gap-1.5">
                      {u.status === 'active' ? (
                        <button onClick={() => updateUser(u.id, { status: 'suspended' })} className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-100">Suspend</button>
                      ) : (
                        <button onClick={() => updateUser(u.id, { status: 'active' })} className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">Activate</button>
                      )}
                      {u.role === 'organizer' && u.verification_status !== 'approved' && (
                        <button onClick={() => updateUser(u.id, { verification_status: 'approved' })} className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">Approve Org</button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'bookings' && (
            <DataTable
              rows={bookings}
              columns={[
                { key: 'ref', label: 'Reference', render: (b) => <span className="font-mono text-xs font-bold">{String(b.booking_reference)}</span> },
                { key: 'att', label: 'Attendee', render: (b) => <div><p className="font-semibold">{String(b.attendee_name)}</p><p className="text-xs text-slate-500">{String(b.attendee_email)}</p></div> },
                { key: 'ev', label: 'Event', render: (b) => String(b.event_title) },
                { key: 'amt', label: 'Total', render: (b) => <strong>{formatAmount(Number(b.total_amount), String(b.currency))}</strong> },
                { key: 'pay', label: 'Payment', render: (b) => <StatusBadge status={String(b.payment_status)} /> },
                { key: 'st', label: 'Booking', render: (b) => <StatusBadge status={String(b.booking_status)} /> },
              ]}
            />
          )}

          {activeTab === 'refunds' && (
            <DataTable
              rows={refunds}
              emptyMessage="No refund requests yet."
              columns={[
                { key: 'ref', label: 'Booking', render: (r) => <span className="font-mono text-xs font-bold">{String(r.booking_reference)}</span> },
                { key: 'u', label: 'User', render: (r) => String(r.full_name) },
                { key: 'amt', label: 'Amount', render: (r) => <strong>{formatAmount(Number(r.amount), String(r.currency))}</strong> },
                { key: 'reason', label: 'Reason', render: (r) => <span className="text-xs">{String(r.reason)}</span> },
                { key: 'st', label: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
                {
                  key: 'act',
                  label: 'Action',
                  render: (r) =>
                    r.status === 'requested' ? (
                      <div className="flex gap-1.5">
                        <button onClick={() => handleRefund(r.id, 'processed')} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white">Process</button>
                        <button onClick={() => handleRefund(r.id, 'rejected')} className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white">Reject</button>
                      </div>
                    ) : <span className="text-xs text-slate-400">Closed</span>,
                },
              ]}
            />
          )}

          {activeTab === 'reviews' && (
            <DataTable
              rows={reviews}
              columns={[
                { key: 'ev', label: 'Event', render: (r) => <span className="font-semibold text-xs">{String(r.event_title)}</span> },
                { key: 'u', label: 'Author', render: (r) => String(r.full_name) },
                { key: 'rt', label: 'Rating', render: (r) => <span className="font-bold text-amber-500">{String(r.rating)} ★</span> },
                { key: 'cm', label: 'Comment', render: (r) => <span className="text-xs">{String(r.comment)}</span> },
                { key: 'st', label: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
                {
                  key: 'act',
                  label: 'Moderate',
                  render: (r) => (
                    <div className="flex gap-1.5">
                      <button onClick={() => modReview(r.id, r.status === 'published' ? 'hidden' : 'published')} className="rounded-lg bg-slate-200 px-2 py-1 text-xs font-semibold dark:bg-slate-700">
                        {r.status === 'published' ? 'Hide' : 'Publish'}
                      </button>
                      <button onClick={() => modReview(r.id, 'delete')} className="rounded-lg bg-red-50 px-2 py-1 text-xs font-semibold text-red-600">Delete</button>
                    </div>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'audit' && (
            <DataTable
              rows={auditLogs}
              columns={[
                { key: 'act', label: 'Action', render: (l) => <span className="font-mono text-xs font-bold text-indigo-700 dark:text-indigo-400">{String(l.action)}</span> },
                { key: 'actor', label: 'Actor', render: (l) => String(l.actor_name || 'System') },
                { key: 'ent', label: 'Entity', render: (l) => `${String(l.entity_type)} #${String(l.entity_id || '—')}` },
                { key: 'at', label: 'Timestamp', render: (l) => <span className="text-xs text-slate-500">{new Date(String(l.created_at)).toLocaleString()}</span> },
              ]}
            />
          )}

          {activeTab === 'settings' && (
            <form onSubmit={saveSettings} className="card-elevated max-w-2xl space-y-4 p-6">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Platform Settings</h2>
              <FormInput label="Platform Name" value={settings.platform_name || ''} onChange={(e) => setSettings({ ...settings, platform_name: e.target.value })} />
              <FormInput label="Tagline" value={settings.tagline || ''} onChange={(e) => setSettings({ ...settings, tagline: e.target.value })} />
              <div className="grid gap-4 sm:grid-cols-2">
                <FormInput label="Contact Email" value={settings.contact_email || ''} onChange={(e) => setSettings({ ...settings, contact_email: e.target.value })} />
                <FormInput label="Contact Phone" value={settings.contact_phone || ''} onChange={(e) => setSettings({ ...settings, contact_phone: e.target.value })} />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <FormInput label="Currency" value={settings.currency || 'PKR'} onChange={(e) => setSettings({ ...settings, currency: e.target.value })} />
                <FormInput label="Service Fee (%)" type="number" step="0.1" value={settings.commission_percent || '2.5'} onChange={(e) => setSettings({ ...settings, commission_percent: e.target.value })} />
                <FormInput label="Tax (%)" type="number" step="0.1" value={settings.tax_percent || '0'} onChange={(e) => setSettings({ ...settings, tax_percent: e.target.value })} />
              </div>
              <button type="submit" className="btn-primary">Save Settings</button>
            </form>
          )}
        </>
      )}
    </DashboardLayout>
  );
}
