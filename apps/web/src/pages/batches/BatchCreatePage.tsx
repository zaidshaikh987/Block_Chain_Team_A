import { ERROR_CODES } from '@supply-chain/contracts';
import { ArrowLeft, Boxes } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ErrorBanner } from '@/components/ErrorBanner';
import { FeatureHero } from '@/components/FeatureHero';
import { Button, Card, Input, Select, Skeleton } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api, type BatchCreatedResponse, type Paginated, type ProductRecord } from '@/lib/api';
import { getErrorCode, getErrorMessage, getFieldErrors } from '@/lib/errors';
import { makeIdempotencyKey } from '@/lib/format';

export function BatchCreatePage() {
  const { handleApiError } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const idemKeyRef = useRef(makeIdempotencyKey());
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  const [productId, setProductId] = useState(params.get('productId') ?? '');
  const [batchNumber, setBatchNumber] = useState('');
  const [quantity, setQuantity] = useState('1000');
  const [manufacturingDate, setManufacturingDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [expiryDate, setExpiryDate] = useState('');
  const [locationText, setLocationText] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = (await api.products.list({ page: 1, limit: 100 })) as Paginated<ProductRecord>;
        if (!active) return;
        setProducts(res.data);
        if (!productId && res.data[0]) {
          setProductId(res.data[0].id);
        }
      } catch (err: unknown) {
        if (handleApiError(err)) return;
        if (active) setError(getErrorMessage(err));
      } finally {
        if (active) setLoadingProducts(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [handleApiError, productId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      const created = (await api.batches.create(
        {
          productId,
          batchNumber: batchNumber.trim(),
          quantity: Number(quantity),
          manufacturingDate: new Date(`${manufacturingDate}T08:00:00.000Z`).toISOString(),
          expiryDate: new Date(`${expiryDate}T08:00:00.000Z`).toISOString(),
          ...(locationText.trim() ? { locationText: locationText.trim() } : {}),
        },
        idemKeyRef.current,
      )) as BatchCreatedResponse;

      pushToast({
        tone: 'success',
        title: 'Batch created',
        description: `Genesis hash and signed QR code issued for ${created.batchNumber}.`,
      });
      navigate(`/batches/${created.id}?tab=qr`, {
        state: { initialQrPayload: created.qr?.payload ?? null },
      });
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      if (getErrorCode(err) === ERROR_CODES.IDEMPOTENCY_CONFLICT) {
        idemKeyRef.current = makeIdempotencyKey();
      }
      const parsed = getFieldErrors(err);
      setFieldErrors(parsed.fields);
      setError(parsed.formError ?? getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <Link
          to="/batches"
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Batches
        </Link>
        <FeatureHero
          compact
          image="/carousel/stage-1-manufacturer.jpg"
          scrim="from-emerald-950/92 via-slate-900/78 to-teal-950/60"
          eyebrow="Manufacturing"
          icon={<Boxes className="h-3.5 w-3.5" />}
          title="Create Batch"
          description="Atomically creates the batch record, genesis SHA-256 custody event, and signed QR code."
        />
      </div>

      <Card className="border-t-4 border-t-emerald-600 p-6 space-y-5">
        {error && <ErrorBanner message={error} />}

        {loadingProducts ? (
          <div className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            You must register at least one product before creating a batch.{' '}
            <Link to="/products/new" className="font-semibold underline">
              Register a product →
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <Select
              id="batch-product"
              label="Product"
              required
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              error={fieldErrors.productId}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.productCode})
                </option>
              ))}
            </Select>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                id="batch-number"
                label="Batch Number"
                required
                placeholder="BATCH-2026-010"
                className="font-mono"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                error={fieldErrors.batchNumber}
              />
              <Input
                id="batch-qty"
                label="Quantity (units)"
                type="number"
                min={1}
                max={100000000}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                error={fieldErrors.quantity}
              />
              <Input
                id="batch-mfg-date"
                label="Manufacturing Date"
                type="date"
                required
                value={manufacturingDate}
                onChange={(e) => setManufacturingDate(e.target.value)}
                error={fieldErrors.manufacturingDate}
              />
              <Input
                id="batch-exp-date"
                label="Expiry Date"
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                error={fieldErrors.expiryDate}
              />
            </div>

            <Input
              id="batch-loc"
              label="Plant / Origin Location"
              placeholder="Plant A, Pune"
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              error={fieldErrors.locationText}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Link
                to="/batches"
                className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </Link>
              <Button type="submit" loading={submitting}>
                Create Batch &amp; Issue QR
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
