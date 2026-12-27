import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarX, SlidersHorizontal } from 'lucide-react';
import { api } from '../../services/api';
import { Category, EventItem, PaginationMeta } from '../../types';
import { EventCard } from '../../components/EventCard';
import { EmptyState, LoadingSpinner, Pagination, SearchBar } from '../../components/UI';

export function ExploreEventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [cities, setCities] = useState<Array<{ city: string; event_count: number }>>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);

  const q = searchParams.get('q') || '';
  const category = searchParams.get('category') || 'all';
  const city = searchParams.get('city') || 'all';
  const venue = searchParams.get('venue') || '';
  const date = searchParams.get('date') || '';
  const sort = searchParams.get('sort') || 'date_asc';
  const page = Number(searchParams.get('page') || 1);
  const featured = searchParams.get('featured') || '';
  const trending = searchParams.get('trending') || '';

  const updateParam = (key: string, val: string) => {
    const next = new URLSearchParams(searchParams);
    if (!val || val === 'all') next.delete(key);
    else next.set(key, val);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  useEffect(() => {
    Promise.all([api.get('/events/categories'), api.get('/events/cities')])
      .then(([c, ct]) => {
        setCategories(c.data.data.categories || []);
        setCities(ct.data.data.cities || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category && category !== 'all') params.set('category', category);
    if (city && city !== 'all') params.set('city', city);
    if (venue) params.set('venue', venue);
    if (date) params.set('date', date);
    if (featured) params.set('featured', featured);
    if (trending) params.set('trending', trending);
    params.set('sort', sort);
    params.set('page', String(page));
    params.set('limit', '9');

    api.get(`/events?${params.toString()}`)
      .then(({ data }) => {
        setEvents(data.data.events || []);
        setMeta(data.meta || null);
      })
      .catch(() => setEvents([]))
      .finally(() => setLoading(false));
  }, [q, category, city, venue, date, sort, page, featured, trending]);

  const clearFilters = () => setSearchParams(new URLSearchParams());

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">Discover Experiences</p>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">Explore Events</h1>
        </div>
        {meta && (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Showing <strong className="text-slate-900 dark:text-white">{events.length}</strong> of {meta.total} events
          </p>
        )}
      </div>

      {/* Filter Panel */}
      <div className="card-elevated mb-8 p-5">
        <div className="mb-4 flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-200">
            <SlidersHorizontal className="h-4 w-4 text-indigo-600" /> Filters & Search
          </span>
          <button onClick={clearFilters} className="text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-400">
            Reset All
          </button>
        </div>
        <div className="grid gap-3 md:grid-cols-6">
          <div className="md:col-span-2">
            <label className="label-text">Event Name / Keyword</label>
            <SearchBar value={q} onChange={(v) => updateParam('q', v)} placeholder="Concerts, AI, Lahore..." />
          </div>
          <div>
            <label className="label-text">Category</label>
            <select value={category} onChange={(e) => updateParam('category', e.target.value)} className="input-field">
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text">City</label>
            <select value={city} onChange={(e) => updateParam('city', e.target.value)} className="input-field">
              <option value="all">All Cities</option>
              {cities.map((c) => (
                <option key={c.city} value={c.city}>{c.city}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text">Date</label>
            <input type="date" value={date} onChange={(e) => updateParam('date', e.target.value)} className="input-field" />
          </div>
          <div>
            <label className="label-text">Sort By</label>
            <select value={sort} onChange={(e) => updateParam('sort', e.target.value)} className="input-field">
              <option value="date_asc">Soonest First</option>
              <option value="popular">Most Popular</option>
              <option value="newest">Recently Added</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* Category quick chips */}
      <div className="mb-6 flex flex-wrap gap-2">
        <button
          onClick={() => updateParam('category', 'all')}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${category === 'all' ? 'bg-indigo-700 text-white' : 'bg-slate-200/70 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300'}`}
        >
          All
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => updateParam('category', c.slug)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${category === c.slug ? 'bg-indigo-700 text-white' : 'bg-slate-200/70 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300'}`}
          >
            {c.name}
          </button>
        ))}
      </div>

      {/* Results */}
      {loading ? (
        <LoadingSpinner label="Finding events..." />
      ) : events.length === 0 ? (
        <EmptyState
          icon={<CalendarX className="h-7 w-7" />}
          title="No matching events found"
          description="Try broadening your search, picking another city, or clearing active filters."
          action={<button onClick={clearFilters} className="btn-primary">Clear Filters</button>}
        />
      ) : (
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((ev) => (
              <EventCard key={ev.id} event={ev} />
            ))}
          </div>
          {meta && (
            <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={(p) => updateParam('page', String(p))} />
          )}
        </>
      )}
    </div>
  );
}
