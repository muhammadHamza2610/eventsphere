import React, { useMemo } from 'react';
import { Seat } from '../types';
import { formatCurrency } from '../utils/format';

export function SeatMap({
  seats,
  selectedIds,
  onToggle,
}: {
  seats: Seat[];
  selectedIds: number[];
  onToggle: (seat: Seat) => void;
}) {
  const grouped = useMemo(() => {
    const map = new Map<string, Seat[]>();
    for (const s of seats) {
      if (!map.has(s.row_label)) map.set(s.row_label, []);
      map.get(s.row_label)!.push(s);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [seats]);

  const seatStyle = (seat: Seat) => {
    const isSelected = selectedIds.includes(seat.id);
    if (isSelected) return 'bg-indigo-700 text-white border-indigo-800 shadow-sm scale-105 ring-2 ring-cyan-400';
    if (seat.status === 'booked') return 'bg-slate-300 text-slate-500 border-slate-300 cursor-not-allowed dark:bg-slate-700 dark:text-slate-500 dark:border-slate-600';
    if (seat.status === 'disabled') return 'bg-slate-100 text-slate-300 border-slate-200 cursor-not-allowed dark:bg-slate-800/40 dark:border-slate-700';
    if (seat.status === 'reserved' && !seat.reserved_by_me) return 'bg-amber-200 text-amber-800 border-amber-300 cursor-not-allowed dark:bg-amber-500/30 dark:text-amber-200';
    if (seat.seat_type === 'vip') return 'bg-violet-50 text-violet-800 border-violet-400 hover:bg-violet-100 dark:bg-violet-500/20 dark:text-violet-200 dark:border-violet-500';
    return 'bg-emerald-50 text-emerald-800 border-emerald-400 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/60';
  };

  return (
    <div className="space-y-5">
      {/* Stage */}
      <div className="mx-auto max-w-md rounded-b-3xl bg-gradient-to-r from-indigo-700 via-blue-600 to-cyan-500 py-2.5 text-center text-xs font-extrabold uppercase tracking-[0.25em] text-white shadow-md">
        STAGE / SCREEN
      </div>

      {/* Seat grid */}
      <div className="overflow-x-auto pb-2">
        <div className="mx-auto flex w-fit flex-col gap-2">
          {grouped.map(([rowLabel, rowSeats]) => (
            <div key={rowLabel} className="flex items-center gap-2">
              <span className="w-6 text-center text-xs font-bold text-slate-500 dark:text-slate-400">{rowLabel}</span>
              <div className="flex items-center gap-1.5">
                {rowSeats.map((seat) => {
                  const disabled =
                    seat.status === 'booked' ||
                    seat.status === 'disabled' ||
                    (seat.status === 'reserved' && !seat.reserved_by_me);
                  return (
                    <button
                      key={seat.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => onToggle(seat)}
                      title={`${seat.seat_code} • ${seat.section} • ${formatCurrency(seat.price)} (${seat.status})`}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg border text-[11px] font-bold transition-all ${seatStyle(seat)}`}
                    >
                      {seat.seat_code}
                    </button>
                  );
                })}
              </div>
              <span className="w-6 text-center text-xs font-bold text-slate-500 dark:text-slate-400">{rowLabel}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-center gap-4 border-t border-slate-100 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
        <span className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded border border-emerald-400 bg-emerald-50" /> Available</span>
        <span className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded border border-violet-400 bg-violet-50" /> VIP</span>
        <span className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded border border-indigo-800 bg-indigo-700" /> Selected</span>
        <span className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded border border-amber-300 bg-amber-200" /> Reserved</span>
        <span className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded border border-slate-300 bg-slate-300" /> Booked</span>
      </div>
    </div>
  );
}
