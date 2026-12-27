import { format, parseISO, isValid } from 'date-fns';

export function formatCurrency(amount?: number | string | null, currency = 'PKR'): string {
  const num = Number(amount || 0);
  if (num === 0) return 'Free';
  return `${currency} ${num.toLocaleString('en-PK', { maximumFractionDigits: 0 })}`;
}

export function formatAmount(amount?: number | string | null, currency = 'PKR'): string {
  const num = Number(amount || 0);
  return `${currency} ${num.toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;
}

export function formatEventDate(dateStr?: string | null, pattern = 'EEE, MMM d, yyyy'): string {
  if (!dateStr) return 'TBA';
  const clean = dateStr.length > 10 ? dateStr : `${dateStr}T00:00:00`;
  const parsed = parseISO(clean);
  if (!isValid(parsed)) {
    const fallback = new Date(dateStr);
    return isValid(fallback) ? format(fallback, pattern) : dateStr;
  }
  return format(parsed, pattern);
}

export function formatTime(timeStr?: string | null): string {
  if (!timeStr) return '';
  const [h, m] = timeStr.slice(0, 5).split(':').map(Number);
  if (Number.isNaN(h)) return timeStr;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hr12 = h % 12 === 0 ? 12 : h % 12;
  return `${hr12}:${String(m || 0).padStart(2, '0')} ${suffix}`;
}

export function statusBadgeClass(status?: string): string {
  switch (status) {
    case 'published':
    case 'confirmed':
    case 'paid':
    case 'valid':
    case 'approved':
    case 'active':
    case 'processed':
    case 'completed':
      return 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/20';
    case 'pending':
    case 'pending_approval':
    case 'refund_requested':
    case 'requested':
    case 'used':
      return 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/20';
    case 'cancelled':
    case 'rejected':
    case 'failed':
    case 'suspended':
    case 'refunded':
      return 'bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-400/20';
    default:
      return 'bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/30';
  }
}

export function humanizeStatus(status?: string): string {
  if (!status) return '—';
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
