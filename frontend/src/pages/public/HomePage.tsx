import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Search,
  MapPin,
  Calendar,
  ArrowRight,
  QrCode,
  Armchair,
  ShieldCheck,
  BarChart3,
  Zap,
  Globe,
  Star,
  Sparkles,
  CheckCircle2,
  Cpu,
  GraduationCap,
  Music,
  Briefcase,
  Trophy,
  Wrench,
  Users,
  Frame,
} from 'lucide-react';
import { api, extractErrorMessage } from '../../services/api';
import { Category, EventItem } from '../../types';
import { EventCard } from '../../components/EventCard';
import { useToast } from '../../context/ToastContext';

const ICON_MAP: Record<string, React.ReactNode> = {
  Cpu: <Cpu className="h-5 w-5" />,
  GraduationCap: <GraduationCap className="h-5 w-5" />,
  Music: <Music className="h-5 w-5" />,
  Briefcase: <Briefcase className="h-5 w-5" />,
  Trophy: <Trophy className="h-5 w-5" />,
  Sparkles: <Sparkles className="h-5 w-5" />,
  Wrench: <Wrench className="h-5 w-5" />,
  Users: <Users className="h-5 w-5" />,
  Frame: <Frame className="h-5 w-5" />,
  Calendar: <Calendar className="h-5 w-5" />,
};

export function HomePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [featured, setFeatured] = useState<EventItem[]>([]);
  const [upcoming, setUpcoming] = useState<EventItem[]>([]);
  const [trending, setTrending] = useState<EventItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [cities, setCities] = useState<Array<{ city: string; event_count: number }>>([]);
  const [searchQ, setSearchQ] = useState('');
  const [searchCity, setSearchCity] = useState('');
  const [searchDate, setSearchDate] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get('/events?featured=true&limit=6'),
      api.get('/events?upcoming=true&limit=6&sort=date_asc'),
      api.get('/events?trending=true&limit=3&sort=popular'),
      api.get('/events/categories'),
      api.get('/events/cities'),
    ])
      .then(([f, u, t, c, ct]) => {
        setFeatured(f.data.data.events || []);
        setUpcoming(u.data.data.events || []);
        setTrending(t.data.data.events || []);
        setCategories(c.data.data.categories || []);
        setCities(ct.data.data.cities || []);
      })
      .catch(() => {});
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQ.trim()) params.set('q', searchQ.trim());
    if (searchCity) params.set('city', searchCity);
    if (searchDate) params.set('date', searchDate);
    navigate(`/events?${params.toString()}`);
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubscribing(true);
    try {
      const { data } = await api.post('/newsletter', { email: newsletterEmail.trim() });
      toast.success(data.message || 'Subscribed!');
      setNewsletterEmail('');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <div className="overflow-x-clip">
      {/* HERO */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#0C4A6E] text-white">
        <div className="pointer-events-none absolute inset-0 opacity-30">
          <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-indigo-500 blur-3xl" />
          <div className="absolute bottom-0 right-0 h-96 w-96 rounded-full bg-cyan-500 blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-16 sm:px-6 sm:pt-24 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-semibold text-cyan-200 backdrop-blur-xs"
            >
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              Discover. Book. Experience.
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
              className="font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl"
            >
              Unforgettable Events,{' '}
              <span className="bg-gradient-to-r from-cyan-300 via-blue-300 to-indigo-300 bg-clip-text text-transparent">
                Booked in Seconds
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg"
            >
              From tech summits and concerts to workshops and university fairs — choose your exact seat, receive tamper-proof QR tickets, and check in seamlessly.
            </motion.p>
          </div>

          {/* Search bar */}
          <motion.form
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            onSubmit={handleSearch}
            className="mx-auto mt-10 max-w-4xl rounded-2xl border border-white/15 bg-white/95 p-3 shadow-2xl backdrop-blur-md dark:bg-slate-900/95"
          >
            <div className="grid gap-2.5 md:grid-cols-12">
              <div className="relative md:col-span-5">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Search events, venues, or topics..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="relative md:col-span-3">
                <MapPin className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <select
                  value={searchCity}
                  onChange={(e) => setSearchCity(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">All Cities</option>
                  {cities.map((c) => (
                    <option key={c.city} value={c.city}>{c.city}</option>
                  ))}
                </select>
              </div>
              <div className="relative md:col-span-2">
                <input
                  type="date"
                  value={searchDate}
                  onChange={(e) => setSearchDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="md:col-span-2">
                <button type="submit" className="btn-primary h-full w-full py-3">
                  Explore
                </button>
              </div>
            </div>
          </motion.form>

          {/* Hero stats */}
          <div className="mx-auto mt-10 flex max-w-2xl flex-wrap items-center justify-center gap-x-10 gap-y-4 text-center">
            <div>
              <p className="text-2xl font-extrabold text-white">20+</p>
              <p className="text-xs text-slate-300">Curated Live Events</p>
            </div>
            <div>
              <p className="text-2xl font-extrabold text-cyan-300">10</p>
              <p className="text-xs text-slate-300">Event Categories</p>
            </div>
            <div>
              <p className="text-2xl font-extrabold text-white">100%</p>
              <p className="text-xs text-slate-300">Encrypted QR Passes</p>
            </div>
            <div>
              <p className="text-2xl font-extrabold text-cyan-300">&lt;2s</p>
              <p className="text-xs text-slate-300">Gate Check-In</p>
            </div>
          </div>
        </div>
      </section>

      {/* POPULAR CATEGORIES */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">Browse by Interest</p>
            <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">Popular Categories</h2>
          </div>
          <Link to="/events" className="hidden items-center gap-1 text-sm font-semibold text-indigo-700 hover:underline sm:inline-flex dark:text-indigo-400">
            All categories <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {categories.slice(0, 10).map((cat) => (
            <Link
              key={cat.id}
              to={`/events?category=${cat.slug}`}
              className="group card-elevated flex items-center gap-3 p-4 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md dark:hover:border-indigo-600"
            >
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
                style={{ backgroundColor: cat.color || '#4338CA' }}
              >
                {ICON_MAP[cat.icon || 'Calendar'] || <Calendar className="h-5 w-5" />}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900 group-hover:text-indigo-700 dark:text-white dark:group-hover:text-indigo-400">{cat.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{cat.event_count ?? 0} events</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* FEATURED EVENTS */}
      <section className="bg-slate-100/70 py-16 dark:bg-slate-900/40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">Editor&apos;s Picks</p>
              <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">Featured Events</h2>
            </div>
            <Link to="/events?featured=true" className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:underline dark:text-indigo-400">
              View all <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((ev) => (
              <EventCard key={ev.id} event={ev} />
            ))}
          </div>
        </div>
      </section>

      {/* UPCOMING EVENTS */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">Don&apos;t Miss Out</p>
            <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">Upcoming Events</h2>
          </div>
          <Link to="/events" className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:underline dark:text-indigo-400">
            Explore all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {upcoming.map((ev) => (
            <EventCard key={ev.id} event={ev} />
          ))}
        </div>
      </section>

      {/* TRENDING */}
      {trending.length > 0 && (
        <section className="bg-slate-100/70 py-16 dark:bg-slate-900/40">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">Selling Fast</p>
                <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">Trending Now</h2>
              </div>
              <Link to="/events?trending=true&sort=popular" className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:underline dark:text-indigo-400">
                See trending <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {trending.map((ev) => (
                <EventCard key={ev.id} event={ev} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* HOW IT WORKS */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">Simple & Seamless</p>
          <h2 className="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">How EventSphere Works</h2>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-4">
          {[
            { step: '01', title: 'Discover Events', desc: 'Filter concerts, summits, workshops & expos by city, category, and date.', icon: <Search className="h-6 w-6" /> },
            { step: '02', title: 'Pick Your Seat', desc: 'Select your exact seat from our live interactive map with timed locking.', icon: <Armchair className="h-6 w-6" /> },
            { step: '03', title: 'Get QR Ticket', desc: 'Receive a cryptographically signed digital QR pass and PDF instantly.', icon: <QrCode className="h-6 w-6" /> },
            { step: '04', title: 'Scan & Enjoy', desc: 'Staff validate your ticket in under 2 seconds with zero double-entry.', icon: <CheckCircle2 className="h-6 w-6" /> },
          ].map((s) => (
            <div key={s.step} className="card-elevated relative p-6">
              <span className="font-display text-4xl font-extrabold text-indigo-100 dark:text-indigo-950">{s.step}</span>
              <div className="mt-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-400">
                {s.icon}
              </div>
              <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* WHY CHOOSE */}
      <section className="bg-slate-900 py-20 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <p className="text-xs font-bold uppercase tracking-wider text-cyan-400">Why EventSphere</p>
              <h2 className="mt-2 text-3xl font-extrabold leading-tight sm:text-4xl">
                Built like a modern SaaS platform for organizers & attendees
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-300">
                EventSphere combines ACID MySQL transactions, real-time Socket.IO analytics, interactive seat maps, and secure QR verification into one unified platform.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/register?role=organizer" className="btn-primary bg-cyan-500 text-slate-950 hover:bg-cyan-400">
                  Launch Your Event
                </Link>
                <Link to="/about" className="inline-flex items-center rounded-xl border border-white/20 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10">
                  Learn More
                </Link>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
              {[
                { icon: <ShieldCheck className="h-5 w-5 text-cyan-400" />, title: 'Anti-Fraud QR Security', desc: 'HMAC-signed verification tokens and atomic check-in locking prevent duplicate scans.' },
                { icon: <Zap className="h-5 w-5 text-cyan-400" />, title: 'Live Availability Sync', desc: 'WebSocket updates keep seat maps and organizer revenue charts live across screens.' },
                { icon: <BarChart3 className="h-5 w-5 text-cyan-400" />, title: 'Organizer Analytics', desc: 'Track daily sales, monthly revenue, ticket tiers, and export attendees to CSV.' },
                { icon: <Globe className="h-5 w-5 text-cyan-400" />, title: 'Multi-Role Access Control', desc: 'Dedicated dashboards for Super Admins, Organizers, Attendees, and Gate Staff.' },
              ].map((f) => (
                <div key={f.title} className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-xs">
                  {f.icon}
                  <h3 className="mt-3 text-base font-bold">{f.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">Community Voices</p>
          <h2 className="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">Loved by Organizers & Attendees</h2>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            { name: 'Bilal Mahmood', role: 'Director, NexTech Pakistan', quote: 'Switching to EventSphere cut our conference gate check-in queues from 40 minutes to under 5 minutes. Live sales charts kept our team aligned all week.' },
            { name: 'Zainab Malik', role: 'Software Engineer & Attendee', quote: 'Picking exact VIP seats and instantly downloading my QR PDF ticket felt effortless. Easily the cleanest ticketing experience I have used.' },
            { name: 'Sana Farooq', role: 'Curator, Heritage Collective', quote: 'Managing multiple ticket tiers, promo codes, and attendee CSV exports from one dashboard saved our team dozens of hours.' },
          ].map((t) => (
            <div key={t.name} className="card-elevated flex flex-col p-6">
              <div className="flex gap-1 text-amber-400">
                {[1, 2, 3, 4, 5].map((i) => <Star key={i} className="h-4 w-4 fill-amber-400" />)}
              </div>
              <p className="mt-4 flex-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">&ldquo;{t.quote}&rdquo;</p>
              <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                <p className="text-sm font-bold text-slate-900 dark:text-white">{t.name}</p>
                <p className="text-xs text-slate-500">{t.role}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* NEWSLETTER */}
      <section className="mx-auto max-w-5xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-gradient-to-r from-indigo-700 via-blue-600 to-cyan-600 p-8 text-center text-white shadow-xl sm:p-12">
          <h2 className="text-2xl font-extrabold sm:text-3xl">Never Miss Your Next Big Experience</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-indigo-100">
            Get early-bird alerts, exclusive promo codes, and curated weekly events delivered straight to your inbox.
          </p>
          <form onSubmit={handleNewsletter} className="mx-auto mt-6 flex max-w-md flex-col gap-2.5 sm:flex-row">
            <input
              type="email"
              required
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="Enter your email address"
              className="flex-1 rounded-xl border border-white/20 bg-white/95 px-4 py-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-cyan-300"
            />
            <button
              type="submit"
              disabled={subscribing}
              className="rounded-xl bg-slate-950 px-6 py-3 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {subscribing ? 'Joining...' : 'Subscribe'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
