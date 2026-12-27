import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Mail, Phone, MapPin } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-1">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-700 via-blue-600 to-cyan-500 text-white">
                <Sparkles className="h-5 w-5" />
              </div>
              <span className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                Event<span className="text-indigo-700 dark:text-indigo-400">Sphere</span>
              </span>
            </Link>
            <p className="mt-3 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              Discover. Book. Experience. Smart event management, interactive seating, and verified QR-code ticketing built for modern live events.
            </p>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">Platform</h4>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-500 dark:text-slate-400">
              <li><Link to="/events" className="hover:text-indigo-700 dark:hover:text-indigo-400">Explore Events</Link></li>
              <li><Link to="/events?featured=true" className="hover:text-indigo-700 dark:hover:text-indigo-400">Featured Events</Link></li>
              <li><Link to="/register?role=organizer" className="hover:text-indigo-700 dark:hover:text-indigo-400">Host an Event</Link></li>
              <li><Link to="/scanner" className="hover:text-indigo-700 dark:hover:text-indigo-400">Staff QR Scanner</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">Company</h4>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-500 dark:text-slate-400">
              <li><Link to="/about" className="hover:text-indigo-700 dark:hover:text-indigo-400">About Us</Link></li>
              <li><Link to="/contact" className="hover:text-indigo-700 dark:hover:text-indigo-400">Contact Support</Link></li>
              <li><Link to="/privacy" className="hover:text-indigo-700 dark:hover:text-indigo-400">Privacy Policy</Link></li>
              <li><Link to="/terms" className="hover:text-indigo-700 dark:hover:text-indigo-400">Terms & Conditions</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">Contact</h4>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-500 dark:text-slate-400">
              <li className="flex items-center gap-2"><Mail className="h-4 w-4 text-indigo-600" /> support@eventsphere.pk</li>
              <li className="flex items-center gap-2"><Phone className="h-4 w-4 text-indigo-600" /> +92 42 3578 9000</li>
              <li className="flex items-center gap-2"><MapPin className="h-4 w-4 text-indigo-600" /> Lahore · Islamabad · Karachi</li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-slate-100 pt-6 text-xs text-slate-500 sm:flex-row dark:border-slate-800 dark:text-slate-400">
          <p>© {new Date().getFullYear()} EventSphere. All rights reserved.</p>
          <p>Built with React, TypeScript, Node.js, Express, Socket.IO & MySQL.</p>
        </div>
      </div>
    </footer>
  );
}
