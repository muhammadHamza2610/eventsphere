import React from 'react';
import { motion } from 'framer-motion';

export function StatCard({
  title,
  value,
  subtitle,
  icon,
  accent = 'indigo',
  trend,
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  accent?: 'indigo' | 'blue' | 'cyan' | 'emerald' | 'amber' | 'rose';
  trend?: string;
}) {
  const accentMap = {
    indigo: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-400',
    blue: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400',
    cyan: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-400',
    emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400',
    rose: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400',
  };

  return (
    <motion.div whileHover={{ y: -2 }} className="card-elevated p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{title}</p>
          <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">{value}</p>
          {(subtitle || trend) && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {trend && <span className="mr-1.5 font-semibold text-emerald-600 dark:text-emerald-400">{trend}</span>}
              {subtitle}
            </p>
          )}
        </div>
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${accentMap[accent]}`}>
          {icon}
        </div>
      </div>
    </motion.div>
  );
}
