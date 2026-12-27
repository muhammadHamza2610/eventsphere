import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, MapPin, Star, Armchair, ArrowUpRight } from 'lucide-react';
import { EventItem } from '../types';
import { formatCurrency, formatEventDate } from '../utils/format';
import { resolveAssetUrl } from '../services/api';

export function EventCard({ event }: { event: EventItem }) {
  const soldOut = Number(event.available_tickets ?? 1) <= 0;

  return (
    <Link
      to={`/events/${event.slug || event.id}`}
      className="group card-elevated flex h-full flex-col overflow-hidden hover:-translate-y-1 hover:border-indigo-300 hover:shadow-lg dark:hover:border-indigo-600"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
        <img
          src={resolveAssetUrl(event.banner_url)}
          alt={event.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span
            className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm"
            style={{ backgroundColor: event.category_color || '#4338CA' }}
          >
            {event.category_name}
          </span>
          {Boolean(event.is_featured) && (
            <span className="rounded-full bg-amber-400/95 px-2.5 py-1 text-[11px] font-bold text-slate-950 shadow-sm">
              Featured
            </span>
          )}
        </div>
        {Boolean(event.has_seating) && (
          <div className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-slate-950/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
            <Armchair className="h-3 w-3 text-cyan-400" /> Seated
          </div>
        )}
        {Number(event.avg_rating) > 0 && (
          <div className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-slate-950/75 px-2 py-1 text-[11px] font-semibold text-amber-300 backdrop-blur-xs">
            <Star className="h-3 w-3 fill-amber-300" /> {event.avg_rating}
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-400">
          <Calendar className="h-3.5 w-3.5" />
          <span>{formatEventDate(event.event_date, 'EEE, MMM d, yyyy')}</span>
        </div>

        <h3 className="mt-2 line-clamp-2 text-base font-bold leading-snug text-slate-900 group-hover:text-indigo-700 dark:text-white dark:group-hover:text-indigo-400">
          {event.title}
        </h3>

        <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{event.venue_name}, {event.city}</span>
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-3.5 mt-4 dark:border-slate-800">
          <div>
            <p className="text-[11px] font-medium text-slate-400">{soldOut ? 'Availability' : 'Starts from'}</p>
            <p className={`text-sm font-extrabold ${soldOut ? 'text-red-600' : 'text-slate-900 dark:text-white'}`}>
              {soldOut ? 'Sold Out' : formatCurrency(event.min_price)}
            </p>
          </div>
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 transition-colors group-hover:bg-indigo-700 group-hover:text-white dark:bg-indigo-500/15 dark:text-indigo-300">
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </div>
      </div>
    </Link>
  );
}
