export interface ResolvedProductImage {
  src: string;
  isPreviewFallback: boolean;
}

const CODE_IMAGE_MAP: Record<string, string> = {
  'PRD-APEX0001': '/products/prd-apex0001.jpg',
  'PRD-APEX0002': '/products/prd-apex0002.jpg',
};

export function resolveProductImage(product: {
  productCode?: string | null;
  imageUrl?: string | null;
  category?: string | null;
}): ResolvedProductImage {
  if (product.imageUrl) {
    return { src: product.imageUrl, isPreviewFallback: false };
  }
  const byCode = product.productCode ? CODE_IMAGE_MAP[product.productCode.toUpperCase()] : undefined;
  if (byCode) {
    return { src: byCode, isPreviewFallback: true };
  }
  const cat = (product.category ?? '').toLowerCase();
  if (cat.includes('hydra') || cat.includes('nutri') || cat.includes('oral')) {
    return { src: '/products/prd-apex0002.jpg', isPreviewFallback: true };
  }
  return { src: '/products/prd-apex0001.jpg', isPreviewFallback: true };
}
