import type { CustodyEventType } from '@supply-chain/contracts';
import {
  AlertOctagon,
  Ban,
  ChevronDown,
  ChevronUp,
  ClockAlert,
  Inbox,
  Link2,
  MapPin,
  PackageCheck,
  PackagePlus,
  Send,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Truck,
  Warehouse,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import type { CustodyEventRecord, PublicVerificationResponse } from '@/lib/api';
import { EVENT_TYPE_META, formatDateTime, ORG_TYPE_META, truncateHash } from '@/lib/format';
import { cn, CopyButton } from './ui';

function getEventIcon(type: CustodyEventType) {
  switch (type) {
    case 'BATCH_CREATED':
      return PackagePlus;
    case 'TRANSFER_INITIATED':
      return Send;
    case 'TRANSFER_ACCEPTED':
      return PackageCheck;
    case 'TRANSFER_REJECTED':
      return XCircle;
    case 'TRANSFER_EXPIRED':
      return ClockAlert;
    case 'TRANSFER_CANCELLED':
      return Ban;
    case 'SHIPPED':
      return Truck;
    case 'RECEIVED':
      return Inbox;
    case 'STORED':
      return Warehouse;
    case 'LISTED_FOR_SALE':
      return Tag;
    case 'SOLD':
      return ShoppingBag;
    case 'RECALLED':
      return AlertOctagon;
  }
}

export function CustodyTimeline({
  events,
  onSelectProof,
}: {
  events: CustodyEventRecord[];
  onSelectProof?: () => void;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const ordered = [...events].sort((a, b) => a.seq - b.seq);

  return (
    <ol className="relative space-y-4">
      {ordered.map((event, idx) => {
        const meta = EVENT_TYPE_META[event.type];
        const Icon = getEventIcon(event.type);
        const isLast = idx === ordered.length - 1;
        const isRecalled = event.type === 'RECALLED';
        const isAdminRecall = isRecalled && event.actor?.role === 'ADMIN';
        const isAnchored = event.ledgerEntry?.anchor?.status === 'ANCHORED';
        const isOpen = Boolean(expanded[event.id]) || isRecalled;
        const reason =
          event.metadata && typeof event.metadata.reason === 'string'
            ? event.metadata.reason
            : null;
        const note =
          event.metadata && typeof event.metadata.note === 'string'
            ? event.metadata.note
            : null;

        return (
          <li key={event.id} className="relative flex gap-4">
            {!isLast && (
              <span
                aria-hidden="true"
                className="absolute top-10 bottom-[-20px] left-[19px] w-px bg-slate-200"
              />
            )}
            <div
              className={cn(
                'relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border',
                meta.nodeBg,
                meta.nodeText,
              )}
            >
              <Icon className="h-4.5 w-4.5" />
            </div>

            <div
              className={cn(
                'min-w-0 flex-1 rounded-xl border bg-white p-4 shadow-xs',
                isRecalled ? 'border-red-400 bg-red-50/40 ring-1 ring-red-200' : 'border-slate-200',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                    #{event.seq}
                  </span>
                  <h4
                    className={cn(
                      'text-sm font-semibold',
                      isRecalled ? 'text-red-800' : 'text-slate-900',
                    )}
                  >
                    {meta.label}
                  </h4>
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[11px] font-medium',
                      meta.badgeClasses,
                    )}
                  >
                    {meta.transition}
                  </span>
                </div>
                <time className="text-xs text-slate-500">{formatDateTime(event.occurredAt)}</time>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                <span className="font-medium text-slate-800">
                  {isAdminRecall
                    ? 'Administrator Recall'
                    : event.actorOrg?.name ?? 'Partner Organization'}
                  {!isAdminRecall && event.actorOrg?.type && (
                    <span className="ml-1.5 font-normal text-slate-500">
                      ({ORG_TYPE_META[event.actorOrg.type].label})
                    </span>
                  )}
                </span>
                {event.actor?.fullName && (
                  <span>By {event.actor.fullName}</span>
                )}
                {event.locationText && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {event.locationText}
                  </span>
                )}
              </div>

              {reason && (
                <div className="mt-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                  <span className="font-semibold">Recall reason:</span> {reason}
                </div>
              )}

              {note && !reason && (
                <p className="mt-2 text-xs text-slate-600 italic">&ldquo;{note}&rdquo;</p>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700">
                    <Link2 className="h-3 w-3 text-slate-400" />
                    {truncateHash(event.hash, 12, 8)}
                  </span>
                  <CopyButton value={event.hash} label="Copy hash" compact />

                  {isAnchored ? (
                    <button
                      type="button"
                      onClick={onSelectProof}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                    >
                      <ShieldCheck className="h-3 w-3" />
                      Anchored
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                      Pending anchor
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setExpanded((prev) => ({ ...prev, [event.id]: !prev[event.id] }))
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
                >
                  {isOpen ? 'Hide chain details' : 'Chain details'}
                  {isOpen ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {isOpen && (
                <div className="mt-2.5 space-y-1.5 rounded-lg bg-slate-50 p-3 font-mono text-[11px] text-slate-600">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-500">seq</span>
                    <span className="text-slate-900">{event.seq}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">hash:</span>{' '}
                    <span className="break-all text-slate-900">{event.hash}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">prevHash:</span>{' '}
                    <span className="break-all text-slate-800">{event.prevHash}</span>
                  </div>
                  {event.merkleRoot && (
                    <div>
                      <span className="text-slate-500">merkleRoot:</span>{' '}
                      <span className="break-all text-emerald-700">{event.merkleRoot}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// Strictly whitelisted public journey timeline (NO UUIDs, NO user names, NO hashes)
export function PublicJourneyTimeline({
  journey,
}: {
  journey: PublicVerificationResponse['journey'];
}) {
  if (journey.length === 0) {
    return <p className="text-sm text-slate-500">No journey steps recorded yet.</p>;
  }

  return (
    <ol className="relative space-y-3.5">
      {journey.map((step, index) => {
        const meta = EVENT_TYPE_META[step.type];
        const orgMeta = ORG_TYPE_META[step.orgType];
        const Icon = getEventIcon(step.type);
        const isLast = index === journey.length - 1;

        return (
          <li key={`${step.type}-${step.occurredAt}-${index}`} className="relative flex gap-3.5">
            {!isLast && (
              <span
                aria-hidden="true"
                className="absolute top-9 bottom-[-18px] left-[17px] w-px bg-slate-200"
              />
            )}
            <div
              className={cn(
                'relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border',
                meta.nodeBg,
                meta.nodeText,
              )}
            >
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <p className="text-sm font-semibold text-slate-900">{meta.label}</p>
                <time className="text-xs text-slate-500">{formatDateTime(step.occurredAt)}</time>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-medium text-slate-800">{step.orgName}</span>
                <span
                  className={cn(
                    'rounded-full border px-2 py-0.5 text-[11px] font-medium',
                    orgMeta.classes,
                  )}
                >
                  {orgMeta.label}
                </span>
              </div>
              {step.locationText && (
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  {step.locationText}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
