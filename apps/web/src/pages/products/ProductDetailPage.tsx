import { ArrowLeft, Package, Plus, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ErrorBanner } from '@/components/ErrorBanner';
import { FeatureHero } from '@/components/FeatureHero';
import {
  Button,
  Card,
  ConfirmDialog,
  Input,
  Skeleton,
  Textarea,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api, type ProductRecord } from '@/lib/api';
import { getErrorMessage, getFieldErrors } from '@/lib/errors';
import { formatCountry, formatDateTime } from '@/lib/format';
import { resolveProductImage } from '@/lib/product-images';

export function ProductDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { user, handleApiError } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [product, setProduct] = useState<ProductRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('');
  const [sku, setSku] = useState('');
  const [description, setDescription] = useState('');

  const canEdit =
    Boolean(product) &&
    (user?.role === 'ADMIN' ||
      (user?.role === 'MANUFACTURER' && product?.manufacturerId === user.organizationId));

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = (await api.products.getById(id)) as ProductRecord;
      setProduct(data);
      setName(data.name);
      setBrand(data.brand ?? '');
      setCategory(data.category ?? '');
      setSku(data.sku ?? '');
      setDescription(data.description ?? '');
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [handleApiError, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSaving(true);
    try {
      const updated = (await api.products.update(id, {
        name: name.trim(),
        brand: brand.trim() || null,
        category: category.trim() || null,
        sku: sku.trim() || null,
        description: description.trim() || null,
      })) as ProductRecord;
      setProduct(updated);
      pushToast({ tone: 'success', title: 'Product updated' });
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      const parsed = getFieldErrors(err);
      setFieldErrors(parsed.fields);
      setError(parsed.formError ?? getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUploadImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploading(true);
    setError(null);
    setFieldErrors({});
    try {
      const updated = (await api.products.uploadImage(id, file, file.name)) as ProductRecord;
      setProduct(updated);
      pushToast({ tone: 'success', title: 'Product image updated' });
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      const parsed = getFieldErrors(err);
      setFieldErrors(parsed.fields);
      const rawMsg = parsed.fields.file ?? getErrorMessage(err);
      setError(
        rawMsg.includes('Something went wrong') || rawMsg.includes('500')
          ? 'Object storage (MinIO / S3) is not running in this local environment. Start Docker Compose to persist new uploaded images — showing the studio preview in the meantime.'
          : rawMsg,
      );
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await api.products.remove(id);
      pushToast({ tone: 'success', title: 'Product deleted' });
      navigate('/products');
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      pushToast({ tone: 'error', title: 'Delete failed', description: getErrorMessage(err) });
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <Link
          to="/products"
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Products
        </Link>
        <FeatureHero
          compact
          image="/carousel/stage-1-manufacturer.jpg"
          scrim="from-teal-950/92 via-slate-900/78 to-brand-900/60"
          eyebrow={product?.productCode ?? 'Product'}
          icon={<Package className="h-3.5 w-3.5" />}
          title={product?.name ?? 'Product Detail'}
          description={
            product?.organization
              ? `${product.organization.name} · ${formatCountry(product.organization.country)}`
              : undefined
          }
          actions={
            user?.role === 'MANUFACTURER' && product?.manufacturerId === user.organizationId ? (
              <Link
                to={`/batches/new?productId=${product.id}`}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-100"
              >
                <Plus className="h-4 w-4" />
                Create Batch
              </Link>
            ) : undefined
          }
        />
      </div>

      {error && <ErrorBanner message={error} onRetry={product ? undefined : () => void load()} />}

      {loading ? (
        <Card className="p-6 space-y-4">
          <Skeleton className="h-40 w-full rounded-lg" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : product ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Image Card */}
          <Card className="overflow-hidden border-t-4 border-t-teal-600">
            {(() => {
              const resolved = resolveProductImage(product);
              return (
                <>
                  <div className="relative h-60 w-full overflow-hidden bg-slate-100">
                    <img
                      src={resolved.src}
                      alt={product.name}
                      className="h-full w-full object-cover object-center"
                    />
                    {resolved.isPreviewFallback && (
                      <span className="absolute bottom-2.5 left-3 rounded-full border border-white/30 bg-black/50 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                        Studio Preview
                      </span>
                    )}
                  </div>
                  <div className="space-y-4 p-5">
                    {canEdit && (
                      <div>
                        <label
                          htmlFor="detail-image-upload"
                          className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {uploading ? 'Uploading…' : 'Replace with Custom Photo'}
                        </label>
                        <input
                          id="detail-image-upload"
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="sr-only"
                          disabled={uploading}
                          onChange={(e) => void handleUploadImage(e)}
                        />
                        {fieldErrors.file && (
                          <p className="mt-1.5 text-xs font-medium text-red-600">
                            {fieldErrors.file}
                          </p>
                        )}
                        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                          PNG / JPEG / WebP up to 5 MB (magic-byte checked). Persisted uploads
                          require MinIO / S3 running on port 9000.
                        </p>
                      </div>
                    )}
                    <div className="space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <p>
                        Code:{' '}
                        <span className="font-mono font-semibold text-slate-900">
                          {product.productCode}
                        </span>
                      </p>
                      {product.updatedAt && <p>Updated: {formatDateTime(product.updatedAt)}</p>}
                    </div>
                  </div>
                </>
              );
            })()}
          </Card>

          {/* Edit / View Details */}
          <Card className="border-t-4 border-t-brand-600 p-6 lg:col-span-2">
            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Input
                    id="edit-name"
                    label="Product Name"
                    required
                    disabled={!canEdit}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    error={fieldErrors.name}
                  />
                </div>
                <Input
                  id="edit-brand"
                  label="Brand"
                  disabled={!canEdit}
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  error={fieldErrors.brand}
                />
                <Input
                  id="edit-category"
                  label="Category"
                  disabled={!canEdit}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  error={fieldErrors.category}
                />
                <Input
                  id="edit-sku"
                  label="SKU"
                  disabled={!canEdit}
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  error={fieldErrors.sku}
                />
              </div>
              <Textarea
                id="edit-desc"
                label="Description"
                disabled={!canEdit}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                error={fieldErrors.description}
              />

              {canEdit && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  <Button
                    variant="danger"
                    size="sm"
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => setConfirmDelete(true)}
                  >
                    Soft Delete
                  </Button>
                  <Button type="submit" loading={saving}>
                    Save Changes
                  </Button>
                </div>
              )}
            </form>
          </Card>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void handleDelete()}
        title="Delete this product?"
        description="This performs a soft delete so existing batches and historical custody records remain verifiable."
        confirmLabel="Soft Delete"
        danger
        loading={deleting}
      />
    </div>
  );
}
