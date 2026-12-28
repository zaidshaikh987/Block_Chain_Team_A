import type { BatchStatus } from '@supply-chain/contracts';
import {
  AlertOctagon,
  Check,
  Factory,
  ShoppingBag,
  Store,
  Truck,
  Warehouse,
} from 'lucide-react';
import { cn } from './ui';

const STAGES = [
  { key: 'AT_MANUFACTURER', label: 'Manufacturer', icon: Factory },
  { key: 'AT_DISTRIBUTOR', label: 'Distributor', icon: Truck },
  { key: 'AT_WAREHOUSE', label: 'Warehouse', icon: Warehouse },
  { key: 'AT_RETAILER', label: 'Retailer', icon: Store },
  { key: 'SOLD', label: 'Sold', icon: ShoppingBag },
] as const;

function getStageIndex(stage: string, status: BatchStatus): number {
  if (status === 'SOLD' || stage === 'SOLD') return 4;
  const idx = STAGES.findIndex((s) => s.key === stage);
  return idx >= 0 ? idx : 0;
}

export function StageStepper({
  stage,
  status,
  className,
}: {
  stage: string;
  status: BatchStatus;
  className?: string;
}) {
  const activeIdx = getStageIndex(stage, status);
  const isRecalled = status === 'RECALLED';
  const isInTransit = status === 'IN_TRANSIT';
  const isSold = status === 'SOLD';

  return (
    <div
      aria-label="Supply chain progress"
      className={cn(
        'rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-xs sm:px-6',
        isRecalled && 'border-red-300 bg-red-50/40',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1">
        {STAGES.map((step, i) => {
          const Icon = step.icon;
          const completed = !isRecalled && (isSold ? true : i < activeIdx);
          const current = !isRecalled && !isSold && i === activeIdx;
          const nextPending = isInTransit && i === activeIdx + 1;
          const isLast = i === STAGES.length - 1;

          return (
            <div key={step.key} className="flex flex-1 items-center min-w-[74px]">
              <div className="flex flex-col items-center gap-1.5 text-center shrink-0">
                <div
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-full border-2 transition-all',
                    isRecalled
                      ? i === activeIdx
                        ? 'border-red-600 bg-red-600 text-white'
                        : 'border-red-200 bg-white text-red-300'
                      : completed
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : current
                          ? 'border-brand-600 bg-brand-50 text-brand-700 ring-4 ring-brand-100'
                          : nextPending
                            ? 'border-amber-500 bg-amber-50 text-amber-700 animate-pulse'
                            : 'border-slate-200 bg-slate-50 text-slate-400',
                  )}
                >
                  {isRecalled && i === activeIdx ? (
                    <AlertOctagon className="h-4 w-4" />
                  ) : completed ? (
                    <Check className="h-4 w-4 stroke-[2.5]" />
                  ) : (
                    <Icon className="h-4 w-4" />
                  )}
                </div>
                <span
                  className={cn(
                    'text-[11px] font-medium whitespace-nowrap',
                    isRecalled && i === activeIdx
                      ? 'font-semibold text-red-700'
                      : completed
                        ? 'text-emerald-800'
                        : current
                          ? 'font-semibold text-brand-800'
                          : nextPending
                            ? 'font-semibold text-amber-800'
                            : 'text-slate-500',
                  )}
                >
                  {step.label}
                </span>
              </div>

              {!isLast && (
                <div
                  aria-hidden="true"
                  className={cn(
                    'mx-2 -mt-5 h-0.5 flex-1 rounded-full min-w-[16px]',
                    isRecalled
                      ? 'bg-red-200'
                      : i < activeIdx || isSold
                        ? 'bg-emerald-500'
                        : nextPending
                          ? 'bg-amber-400'
                          : 'bg-slate-200',
                  )}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
