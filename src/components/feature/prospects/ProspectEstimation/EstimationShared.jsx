import { cn } from '@/utils/helpers';

// Small pieces shared by the estimation steps.

export const STATUS_STYLES = {
  Draft: 'bg-amber-50 text-amber-700 border-amber-200',
  Sent: 'bg-blue-50 text-blue-700 border-blue-200',
  'Returned for correction': 'bg-rose-50 text-rose-700 border-rose-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  // Quotation statuses
  Accepted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Superseded: 'bg-slate-100 text-slate-500 border-slate-200',
  Expired: 'bg-orange-50 text-orange-700 border-orange-200',
  Cancelled: 'bg-slate-100 text-slate-500 border-slate-200',
};

export const inputClass =
  'rounded-md border border-slate-300 px-2 py-1 text-xs focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15';

export function Card({ title, subtitle, action, children, className, bodyClassName }) {
  return (
    <section className={cn('overflow-hidden rounded-xl border border-slate-200 bg-white', className)}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-3 py-3 sm:px-4">
          <div className="min-w-0 max-w-full">
            <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
            {subtitle && <p className="text-[11px] text-slate-500">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={cn('p-4', bodyClassName)}>{children}</div>
    </section>
  );
}

export function StatusPill({ status }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
        STATUS_STYLES[status] || 'border-slate-200 bg-slate-100 text-slate-600'
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

export function MetricCard({ label, value, hint, icon: Icon }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-medium text-slate-500">{label}</p>
        {Icon && <Icon size={15} className="text-slate-400" />}
      </div>
      <p className="mt-1 text-lg font-semibold text-slate-900">{value}</p>
      {hint && <p className="text-[10px] text-slate-400">{hint}</p>}
    </div>
  );
}