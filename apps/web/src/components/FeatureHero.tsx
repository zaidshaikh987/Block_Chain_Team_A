import type { ReactNode } from 'react';
import { cn } from './ui';

export function FeatureHero({
  image,
  scrim = 'from-slate-950/92 via-slate-900/78 to-teal-950/65',
  eyebrow,
  icon,
  title,
  description,
  actions,
  compact = false,
  className,
}: {
  image: string;
  scrim?: string;
  eyebrow?: string;
  icon?: ReactNode;
  title: string;
  description?: string;
  actions?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'relative overflow-hidden rounded-2xl border border-slate-800/40 bg-slate-950 shadow-md shadow-slate-300/40',
        className,
      )}
    >
      <img
        src={image}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      <div aria-hidden="true" className={cn('absolute inset-0 bg-gradient-to-r', scrim)} />
      <div
        className={cn(
          'relative flex flex-col gap-4 text-white sm:flex-row sm:items-end sm:justify-between',
          compact ? 'px-5 py-5 sm:px-6' : 'px-6 py-6 sm:px-7 sm:py-7',
        )}
      >
        <div className="min-w-0 max-w-2xl space-y-1.5">
          {eyebrow && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/35 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-emerald-200 uppercase backdrop-blur-sm">
              {icon}
              {eyebrow}
            </span>
          )}
          <h1
            className={cn(
              'font-bold tracking-tight text-white drop-shadow-sm',
              compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl',
            )}
          >
            {title}
          </h1>
          {description && (
            <p className="text-xs leading-relaxed text-slate-200/90 sm:text-sm">{description}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>
    </section>
  );
}
