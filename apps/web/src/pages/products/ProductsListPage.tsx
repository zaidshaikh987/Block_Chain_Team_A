import { Boxes, Image, Layers, Package, Plus, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { KpiCard } from '@/components/Charts';
import { ErrorBanner } from '@/components/ErrorBanner';
import { FeatureHero } from '@/components/FeatureHero';
import {
  Badge,
  Card,
  EmptyState,
  Input,
  Pagination,
  Skeleton,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { computeProductStats } from '@/lib/analytics';
import { api, type Paginated, type ProductRecord } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { formatCountry } from '@/lib/format';

export function ProductsListPage() {
  const { user, handleApiError } = useAuth();
  const isManufacturer = user?.role === 'MANUFACTURER';

  const [data, setData] = useState<Paginated<ProductRecord> | null>(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = (await api.products.list({
        page,
        limit: Math.min(100, limit),
        sort: '-createdAt',
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(category.trim() ? { category: category.trim() } : {}),
      })) as Paginated<ProductRecord>;
      setData(res);
    } catch (err: unknown) {
      if (handleApiError(err)) return;
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [category, handleApiError, limit, page, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const hasFilters = Boolean(search.trim() || category.trim());
  const stats = computeProductStats(data?.data ?? []);

  return (
    <div className="space-y-6">
      <FeatureHero
        image="/carousel/stage-1-manufacturer.jpg"
        scrim="from-teal-950/92 via-slate-900/78 to-brand-900/60"
        eyebrow="Catalog"
        icon={<Package className="h-3.5 w-3.5" />}
        title="Products"
        description={
          isManufacturer
            ? 'Manage registered product lines, SKUs, and product imagery.'
            : user?.role === 'ADMIN'
              ? 'View and oversee all registered products across manufacturers.'
              : 'Products linked to batches handled by your organization.'
        }
        actions={
          isManufacturer ? (
            <Link
              to="/products/new"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-100"
            >
              <Plus className="h-4 w-4" />
              Register Product
            </Link>
          ) : undefined
        }
      />

      {/* Catalog Analytics Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          label="Products"
          value={data?.meta.total ?? 0}
          icon={<Package className="h-4.5 w-4.5" />}
          iconBg="bg-brand-600 text-white"
          accentBar="border-t-brand-600"
        />
        <KpiCard
          label="Linked Batches"
          value={stats.totalBatches}
          icon={<Boxes className="h-4.5 w-4.5" />}
          iconBg="bg-emerald-600 text-white"
          accentBar="border-t-emerald-600"
        />
        <KpiCard
          label="Categories"
          value={stats.categoryCount}
          icon={<Layers className="h-4.5 w-4.5" />}
          iconBg="bg-indigo-600 text-white"
          accentBar="border-t-indigo-600"
        />
        <KpiCard
          label="With Imagery"
          value={stats.withImage}
          sublabel="Presigned S3 / MinIO"
          icon={<Image className="h-4.5 w-4.5" />}
          iconBg="bg-sky-600 text-white"
          accentBar="border-t-sky-600"
        />
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search products"
              placeholder="Search by name, product code, brand, or SKU…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9"
            />
          </div>
          <Input
            aria-label="Filter by category"
            placeholder="Category filter (e.g. Pharmaceuticals)"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="p-5 space-y-3">
              <Skeleton className="h-28 w-full rounded-lg" />
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </Card>
          ))}
        </div>
      ) : data && data.data.length > 0 ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data.data.map((product) => (
              <Link
                key={product.id}
                to={`/products/${product.id}`}
                className="group relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md"
              >
                <span aria-hidden="true" className="h-1 w-full bg-gradient-to-r from-brand-600 to-teal-400" />
                <div className="flex flex-1 flex-col p-5">
                  <div className="mb-4 flex h-32 w-full items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-gradient-to-br from-slate-50 to-slate-100/80">
                    {product.imageUrl ? (
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="text-center text-slate-400">
                        <Package className="mx-auto h-9 w-9 text-slate-300" />
                        <p className="mt-1 font-mono text-[10px] tracking-wider uppercase">
                          {product.category ?? 'Catalog Item'}
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 group-hover:text-brand-800">
                      {product.name}
                    </h3>
                    <span className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                      {product.productCode}
                    </span>
                  </div>
                  {product.brand && (
                    <p className="mt-1 text-xs text-slate-600">Brand: {product.brand}</p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {product.category && <Badge>{product.category}</Badge>}
                    {product._count && (
                      <Badge className="border-brand-200 bg-brand-50 text-brand-700">
                        {product._count.batches} {product._count.batches === 1 ? 'batch' : 'batches'}
                      </Badge>
                    )}
                  </div>
                  {product.organization && (
                    <p className="mt-auto border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                      {product.organization.name} · {formatCountry(product.organization.country)}
                    </p>
                  )}
                </div>
              </Link>
            ))}
          </div>
          <Card className="overflow-hidden">
            <Pagination
              page={data.meta.page}
              totalPages={data.meta.totalPages}
              total={data.meta.total}
              limit={data.meta.limit}
              onPageChange={setPage}
              onLimitChange={(next) => {
                setLimit(next);
                setPage(1);
              }}
            />
          </Card>
        </div>
      ) : (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title={hasFilters ? 'No products match your filters.' : 'No products registered yet.'}
          description={
            hasFilters
              ? 'Try clearing your search or category filter.'
              : isManufacturer
                ? 'Register your first product to start creating tracked batches.'
                : 'Products appear here once your organization handles a batch.'
          }
          action={
            hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategory('');
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Clear filters
              </button>
            ) : isManufacturer ? (
              <Link
                to="/products/new"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"
              >
                <Plus className="h-4 w-4" />
                Register product
              </Link>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
