import type {
  AnchorStatus,
  BatchStatus,
  OrgStatus,
  OrgType,
  QrStatus,
  TransferStatus,
} from '@supply-chain/contracts';
import {
  AlertOctagon,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Factory,
  Loader2,
  ShoppingBag,
  Store,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import {
  ANCHOR_STATUS_META,
  BATCH_STATUS_META,
  getStageLabel,
  ORG_STATUS_META,
  ORG_TYPE_META,
  QR_STATUS_META,
  TRANSFER_STATUS_META,
  type BadgeTone,
} from '@/lib/format';

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

// ---- Button ----

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800 border border-brand-700/30 shadow-sm disabled:bg-brand-300',
  secondary:
    'bg-slate-900 text-white hover:bg-slate-800 active:bg-slate-950 border border-slate-900 shadow-sm disabled:bg-slate-400',
  outline:
    'bg-white text-slate-700 hover:bg-slate-50 active:bg-slate-100 border border-slate-300 shadow-xs disabled:text-slate-400 disabled:bg-slate-50',
  danger:
    'bg-red-600 text-white hover:bg-red-700 active:bg-red-800 border border-red-700/40 shadow-sm disabled:bg-red-300',
  ghost:
    'bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent disabled:text-slate-300',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs rounded-md gap-1.5',
  md: 'h-10 px-4 text-sm rounded-lg gap-2',
  lg: 'h-11 px-5 text-sm rounded-lg gap-2 font-semibold',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'focus-ring inline-flex items-center justify-center font-medium transition-colors whitespace-nowrap select-none',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : icon}
      {children}
    </button>
  );
}

// ---- Card ----

export function Card({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('rounded-xl border border-slate-200 bg-white shadow-xs', className)}>
      {children}
    </div>
  );
}

// ---- Page Header ----

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1 text-xs font-semibold tracking-wider text-brand-700 uppercase">
            {eyebrow}
          </p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

// ---- Badges ----

function ToneBadge({ tone, className }: { tone: BadgeTone; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        tone.classes,
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', tone.dot)} />
      {tone.label}
    </span>
  );
}

export function Badge({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700 whitespace-nowrap',
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatusPill({ status, className }: { status: BatchStatus; className?: string }) {
  const meta = BATCH_STATUS_META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        meta.classes,
        className,
      )}
    >
      {status === 'ACTIVE' && <CheckCircle2 className="h-3.5 w-3.5" />}
      {status === 'IN_TRANSIT' && <Truck className="h-3.5 w-3.5" />}
      {status === 'SOLD' && <ShoppingBag className="h-3.5 w-3.5" />}
      {status === 'RECALLED' && <AlertOctagon className="h-3.5 w-3.5" />}
      {meta.label}
    </span>
  );
}

export function StageBadge({ stage, className }: { stage: string; className?: string }) {
  const Icon =
    stage === 'AT_MANUFACTURER'
      ? Factory
      : stage === 'AT_DISTRIBUTOR'
        ? Truck
        : stage === 'AT_WAREHOUSE'
          ? Warehouse
          : stage === 'AT_RETAILER'
            ? Store
            : stage === 'SOLD'
              ? ShoppingBag
              : AlertOctagon;
  const isRecalled = stage === 'RECALLED';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        isRecalled
          ? 'border-red-300 bg-red-50 text-red-700'
          : 'border-slate-200 bg-slate-50 text-slate-700',
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      {getStageLabel(stage)}
    </span>
  );
}

export function OrgTypeBadge({ type }: { type: OrgType }) {
  return <ToneBadge tone={ORG_TYPE_META[type]} />;
}

export function OrgStatusBadge({ status }: { status: OrgStatus }) {
  return <ToneBadge tone={ORG_STATUS_META[status]} />;
}

export function TransferStatusBadge({ status }: { status: TransferStatus }) {
  return <ToneBadge tone={TRANSFER_STATUS_META[status]} />;
}

export function QrStatusBadge({ status }: { status: QrStatus }) {
  return <ToneBadge tone={QR_STATUS_META[status]} />;
}

export function AnchorStatusBadge({ status }: { status: AnchorStatus }) {
  return <ToneBadge tone={ANCHOR_STATUS_META[status]} />;
}

// ---- Form Controls ----

interface FieldWrapperProps {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
}: FieldWrapperProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-sm font-medium text-slate-700"
      >
        {label}
        {required && <span className="ml-0.5 text-red-600">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

const INPUT_BASE =
  'focus-ring block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors disabled:bg-slate-50 disabled:text-slate-500';

export function Input({
  label,
  error,
  hint,
  required,
  className,
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
  hint?: string;
}) {
  const input = (
    <input
      id={id}
      aria-invalid={Boolean(error)}
      className={cn(
        INPUT_BASE,
        error && 'border-red-400 bg-red-50/30 focus-visible:border-red-500',
        className,
      )}
      {...props}
    />
  );
  if (!label) return input;
  return (
    <Field label={label} htmlFor={id} error={error} hint={hint} required={required}>
      {input}
    </Field>
  );
}

export function Select({
  label,
  error,
  hint,
  required,
  className,
  id,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  error?: string;
  hint?: string;
}) {
  const select = (
    <div className="relative h-10 overflow-hidden rounded-lg">
      <select
        id={id}
        aria-invalid={Boolean(error)}
        className={cn(
          INPUT_BASE,
          'vc-select h-10 appearance-none bg-white py-0 pr-9 leading-10 cursor-pointer',
          error && 'border-red-400 bg-red-50/30',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400"
      />
    </div>
  );
  if (!label) return select;
  return (
    <Field label={label} htmlFor={id} error={error} hint={hint} required={required}>
      {select}
    </Field>
  );
}

export function Textarea({
  label,
  error,
  hint,
  required,
  className,
  id,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  error?: string;
  hint?: string;
}) {
  const area = (
    <textarea
      id={id}
      aria-invalid={Boolean(error)}
      className={cn(
        INPUT_BASE,
        'min-h-[88px] resize-y',
        error && 'border-red-400 bg-red-50/30',
        className,
      )}
      {...props}
    />
  );
  if (!label) return area;
  return (
    <Field label={label} htmlFor={id} error={error} hint={hint} required={required}>
      {area}
    </Field>
  );
}

// ---- Copy Button ----

export function CopyButton({
  value,
  label = 'Copy',
  className,
  compact = false,
}: {
  value: string;
  label?: string;
  className?: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const onCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  }, [value]);

  return (
    <button
      type="button"
      onClick={() => void onCopy()}
      title={copied ? 'Copied!' : label}
      className={cn(
        'focus-ring inline-flex min-h-[32px] min-w-[32px] items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900',
        copied && 'border-emerald-300 bg-emerald-50 text-emerald-700',
        className,
      )}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {!compact && <span>{copied ? 'Copied' : label}</span>}
    </button>
  );
}

// ---- Skeleton ----

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-slate-200/80', className)} />;
}

// ---- Empty State ----

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/70 px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ---- Modal ----

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className={cn(
          'animate-fade-up relative z-10 w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto',
          maxWidth,
        )}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="modal-title" className="text-lg font-semibold text-slate-900">
              {title}
            </h2>
            {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="focus-ring rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---- Confirm Dialog ----

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  danger = false,
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} description={description} maxWidth="max-w-md">
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button
          variant={danger ? 'danger' : 'primary'}
          onClick={onConfirm}
          loading={loading}
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

// ---- Pagination (limit capped at 100 per API spec) ----

export function Pagination({
  page,
  totalPages,
  total,
  limit,
  onPageChange,
  onLimitChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onPageChange: (next: number) => void;
  onLimitChange?: (next: number) => void;
}) {
  const safeTotalPages = Math.max(1, totalPages);
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600 sm:flex-row">
      <div className="flex items-center gap-3">
        <span>
          Showing <span className="font-semibold text-slate-900">{start}</span>–
          <span className="font-semibold text-slate-900">{end}</span> of{' '}
          <span className="font-semibold text-slate-900">{total}</span>
        </span>
        {onLimitChange && (
          <select
            aria-label="Rows per page"
            value={limit}
            onChange={(e) => onLimitChange(Math.min(100, Number(e.target.value)))}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700"
          >
            {[10, 20, 50, 100].map((size) => (
              <option key={size} value={size}>
                {size} / page
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          icon={<ChevronLeft className="h-3.5 w-3.5" />}
        >
          Prev
        </Button>
        <span className="px-2 font-medium text-slate-700">
          Page {page} of {safeTotalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= safeTotalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
