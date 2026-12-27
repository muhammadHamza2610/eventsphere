import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone, ShieldCheck, Sparkles, Users, QrCode } from 'lucide-react';
import { api, extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3.5 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
          <Sparkles className="h-3.5 w-3.5" /> About EventSphere
        </span>
        <h1 className="mt-4 font-display text-4xl font-extrabold text-slate-900 dark:text-white">
          Reimagining How Live Events Are Discovered & Managed
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
          EventSphere is a full-stack smart event management and ticketing SaaS platform built to unite attendees, organizers, gate staff, and platform administrators on one real-time, secure architecture.
        </p>
      </div>

      <div className="mt-14 grid gap-6 md:grid-cols-3">
        {[
          { icon: <Users className="h-6 w-6 text-indigo-600" />, title: 'Four Role Workflows', desc: 'Tailored workspaces for Super Admins, Organizers, Attendees, and Event Gate Staff with strict JWT + RBAC protection.' },
          { icon: <QrCode className="h-6 w-6 text-cyan-600" />, title: 'Anti-Duplicate QR Engine', desc: 'Every ticket receives a signed verification token and checks in atomically inside a MySQL InnoDB transaction.' },
          { icon: <ShieldCheck className="h-6 w-6 text-emerald-600" />, title: 'Production Architecture', desc: 'Built with React TypeScript, Node.js, Express, Socket.IO, and a normalized 28-table MySQL relational schema.' },
        ].map((card) => (
          <div key={card.title} className="card-elevated p-6">
            <div className="mb-3 inline-flex rounded-xl bg-slate-100 p-3 dark:bg-slate-800">{card.icon}</div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">{card.title}</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{card.desc}</p>
          </div>
        ))}
      </div>

      <div className="mt-14 rounded-3xl bg-gradient-to-r from-indigo-700 to-cyan-600 p-8 text-center text-white">
        <h2 className="text-2xl font-extrabold">Ready to host your next event?</h2>
        <p className="mt-2 text-sm text-indigo-100">Create an organizer account and publish with interactive seating and live analytics.</p>
        <div className="mt-5 flex justify-center gap-3">
          <Link to="/register?role=organizer" className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-indigo-700 hover:bg-indigo-50">Become an Organizer</Link>
          <Link to="/events" className="rounded-xl border border-white/30 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/10">Explore Events</Link>
        </div>
      </div>
    </div>
  );
}

export function ContactPage() {
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const { data } = await api.post('/contact', form);
      toast.success(data.message);
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">Get in Touch</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold text-slate-900 dark:text-white">Contact EventSphere</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Have a question about hosting an event, ticketing refunds, or technical integration? Send us a message and our support desk will reply promptly.
          </p>
          <div className="mt-8 space-y-4 text-sm text-slate-700 dark:text-slate-300">
            <div className="flex items-center gap-3"><Mail className="h-5 w-5 text-indigo-600" /> support@eventsphere.pk</div>
            <div className="flex items-center gap-3"><Phone className="h-5 w-5 text-indigo-600" /> +92 42 3578 9000</div>
            <div className="flex items-center gap-3"><MapPin className="h-5 w-5 text-indigo-600" /> Gulberg III, Lahore, Pakistan</div>
          </div>
        </div>
        <div className="lg:col-span-7">
          <form onSubmit={handleSubmit} className="card-elevated space-y-4 p-6 sm:p-8">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label-text">Your Name</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input-field" placeholder="Full name" />
              </div>
              <div>
                <label className="label-text">Email Address</label>
                <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-field" placeholder="you@example.com" />
              </div>
            </div>
            <div>
              <label className="label-text">Subject</label>
              <input required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="input-field" placeholder="How can we help?" />
            </div>
            <div>
              <label className="label-text">Message</label>
              <textarea required rows={5} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="input-field" placeholder="Write your message..." />
            </div>
            <button type="submit" disabled={sending} className="btn-primary w-full py-3">
              {sending ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
      <h1 className="font-display text-3xl font-extrabold text-slate-900 dark:text-white">Privacy Policy</h1>
      <div className="card-elevated mt-6 space-y-4 p-8 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        <p><strong>Effective Date:</strong> December 2026</p>
        <p>EventSphere respects your privacy and protects your account information using modern cryptographic practices, including bcrypt password hashing, signed JWT sessions, and parameterized database queries.</p>
        <p>We collect only the information required to process ticket bookings, generate QR entry passes, deliver transactional emails, and prevent fraud. We never store raw credit card numbers or CVV codes.</p>
        <p>You may update your profile details or request account deactivation by contacting support@eventsphere.pk.</p>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
      <h1 className="font-display text-3xl font-extrabold text-slate-900 dark:text-white">Terms & Conditions</h1>
      <div className="card-elevated mt-6 space-y-4 p-8 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        <p><strong>1. Ticket Validity:</strong> Each EventSphere QR ticket is uniquely signed and valid for a single check-in. Attempting to reuse a scanned QR code will be flagged by our scanner system.</p>
        <p><strong>2. Pricing & Fees:</strong> All ticket prices, coupon discounts, and service fees are computed and validated strictly on the server at checkout.</p>
        <p><strong>3. Cancellations & Refunds:</strong> Eligible bookings may be cancelled prior to check-in. Paid bookings requesting refunds are reviewed by the EventSphere administration team.</p>
        <p><strong>4. Organizer Responsibility:</strong> Organizers must submit accurate event details. Listings are reviewed prior to publication.</p>
      </div>
    </div>
  );
}
