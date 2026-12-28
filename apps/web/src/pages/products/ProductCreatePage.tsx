import { ERROR_CODES } from '@supply-chain/contracts';
import { ArrowLeft, Package, Upload } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ErrorBanner } from '@/components/ErrorBanner';
import { FeatureHero } from '@/components/FeatureHero';
import { Button, Card, Input, Textarea } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api, type ProductRecord } from '@/lib/api';
import { getErrorCode, getErrorMessage, getFieldErrors } from '@/lib/errors';
import { makeIdempotencyKey } from '@/lib/format';

export function ProductCreatePage() {
  const { handleApiError } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const idemKeyRef = useRef(makeIdempotencyKey());
  const [name, setName] = useState('');
  const [productCode, setProductCode] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('');
  const [sku, setSku] = useState('');
  const [description, setDescription] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      const created = (await api.products.create(
        {
          name: name.trim(),
          ...(productCode.trim() ? { productCode: productCode.trim().toUpperCase() } : {}),
          ...(brand.trim() ? { brand: brand.trim() } : {}),
          ...(category.trim() ? { category: category.trim() } : {}),
          ...(sku.trim() ? { sku: sku.trim() } : {}),
          ...(description.trim() ? { description: description.trim() } : {}),
        },
        idemKeyRef.current,
      )) as ProductRecord;

      if (imageFile) {
        try {
          await api.products.uploadImage(created.id, imageFile, imageFile.name);
        } catch (imgErr: unknown) {
          pushToast({
            tone: 'warning',
            title: 'Product created, image upload failed',
            description: getErrorMessage(imgErr),
          });
          navigate(`/products/${created.id}`);
          return;
        }
      }

      pushToast({
        tone: 'success',
        title: 'Product registered',
        description: `${created.productCode} — ${created.name}`,
      });
      navigate(`/products/${created.id}`);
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
          eyebrow="Catalog"
          icon={<Package className="h-3.5 w-3.5" />}
          title="Register Product"
          description="Leave Product Code blank to auto-generate a PRD-XXXXXXXX identifier."
        />
      </div>

      <Card className="border-t-4 border-t-brand-600 p-6 space-y-5">
        {error && <ErrorBanner message={error} />}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input
                id="prod-name"
                label="Product Name"
                required
                placeholder="Paracetamol 500mg Tablets"
                value={name}
                onChange={(e) => setName(e.target.value)}
                error={fieldErrors.name}
              />
            </div>
            <Input
              id="prod-code"
              label="Product Code (Optional)"
              placeholder="PRD-A1B2C3D4"
              hint="Format: PRD- followed by 8 uppercase alphanumeric chars"
              value={productCode}
              onChange={(e) => setProductCode(e.target.value.toUpperCase())}
              className="font-mono"
              error={fieldErrors.productCode}
            />
            <Input
              id="prod-sku"
              label="SKU"
              placeholder="APEX-PARA-500"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              error={fieldErrors.sku}
            />
            <Input
              id="prod-brand"
              label="Brand"
              placeholder="ApexRelief"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              error={fieldErrors.brand}
            />
            <Input
              id="prod-category"
              label="Category"
              placeholder="Pharmaceuticals"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              error={fieldErrors.category}
            />
          </div>

          <Textarea
            id="prod-desc"
            label="Description"
            placeholder="Packaging specs, dosage, storage notes…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            error={fieldErrors.description}
          />

          <div className="space-y-1.5">
            <label htmlFor="prod-image" className="block text-sm font-medium text-slate-700">
              Product Image (Optional)
            </label>
            <label
              htmlFor="prod-image"
              className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-600 hover:border-brand-400 hover:bg-brand-50/40"
            >
              <Upload className="h-4 w-4 shrink-0 text-slate-500" />
              <span className="truncate">
                {imageFile ? imageFile.name : 'Choose PNG, JPEG, or WebP (max 5 MB)'}
              </span>
            </label>
            <input
              id="prod-image"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
            />
            {fieldErrors.file && (
              <p className="text-xs font-medium text-red-600">{fieldErrors.file}</p>
            )}
            <p className="text-[11px] text-slate-500">
              Persisted image uploads require MinIO / S3 running on port 9000.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Link
              to="/products"
              className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </Link>
            <Button type="submit" loading={submitting}>
              Register Product
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
