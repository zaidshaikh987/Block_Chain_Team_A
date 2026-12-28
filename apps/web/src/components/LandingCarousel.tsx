import {
  ChevronLeft,
  ChevronRight,
  Factory,
  Pause,
  Play,
  QrCode,
  Store,
  Truck,
  Warehouse,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

interface StageSlide {
  id: string;
  stageNum: string;
  label: string;
  headline: string;
  caption: string;
  image: string;
  alt: string;
  icon: typeof Factory;
}

const SLIDES: StageSlide[] = [
  {
    id: 'manufacturer',
    stageNum: '01',
    label: 'Manufacturer',
    headline: 'Sealed & Tagged at the Source',
    caption:
      'Every batch is registered on the production line with its unique product code, manufacturing dates, and signed QR label.',
    image: '/carousel/stage-1-manufacturer.jpg',
    alt: 'Sealed medicine boxes with QR labels moving along a pharmaceutical manufacturing line',
    icon: Factory,
  },
  {
    id: 'distributor',
    stageNum: '02',
    label: 'Distributor',
    headline: 'Verified Dispatch & Transit Handoff',
    caption:
      'Custody transfers move only when the receiving distributor formally accepts the shipment within its live validity window.',
    image: '/carousel/stage-2-distributor.jpg',
    alt: 'Refrigerated logistics truck loading sealed pallets at a distribution hub dock',
    icon: Truck,
  },
  {
    id: 'warehouse',
    stageNum: '03',
    label: 'Warehouse',
    headline: 'Cold-Chain Storage & Tracking',
    caption:
      'Each pallet check-in and storage milestone is scanned and appended sequentially with full chain traceability.',
    image: '/carousel/stage-3-warehouse.jpg',
    alt: 'Warehouse specialist scanning a pallet QR code inside a modern cold-chain facility',
    icon: Warehouse,
  },
  {
    id: 'retailer',
    stageNum: '04',
    label: 'Retailer',
    headline: 'Trusted Stock on the Pharmacy Shelf',
    caption:
      'Retailers verify every incoming batch before listing it for sale, keeping recalled or expired goods off the counter.',
    image: '/carousel/stage-4-retailer.jpg',
    alt: 'Pharmacist inspecting a sealed medicine box inside a sunlit modern pharmacy',
    icon: Store,
  },
  {
    id: 'customer',
    stageNum: '05',
    label: 'Customer',
    headline: 'Scan & Confirm in Seconds — No Login',
    caption:
      'Any buyer scans the printed QR code with a phone camera to verify authenticity, origin, expiry date, and full journey.',
    image: '/carousel/stage-5-customer.jpg',
    alt: 'Customer hands scanning a product QR code with a smartphone showing a green verification checkmark',
    icon: QrCode,
  },
];

export function LandingCarousel() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const next = useCallback(() => {
    setIndex((i) => (i + 1) % SLIDES.length);
  }, []);

  const prev = useCallback(() => {
    setIndex((i) => (i - 1 + SLIDES.length) % SLIDES.length);
  }, []);

  useEffect(() => {
    if (paused) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(next, 4500);
    return () => window.clearInterval(timer);
  }, [next, paused]);

  return (
    <div
      className="mx-auto w-full outline-none"
      tabIndex={0}
      role="region"
      aria-roledescription="carousel"
      aria-label="Product journey through the five supply chain stages"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') next();
        if (e.key === 'ArrowLeft') prev();
      }}
    >
      {/* Main Sliding Image Viewport */}
      <div className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-900 shadow-xl shadow-slate-300/50">
        <div
          className="flex transition-transform duration-700 ease-out"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {SLIDES.map((slide) => {
            const Icon = slide.icon;
            return (
              <div
                key={slide.id}
                className="relative h-[250px] w-full shrink-0 sm:h-[320px] lg:h-[360px]"
              >
                <img
                  src={slide.image}
                  alt={slide.alt}
                  className="h-full w-full object-cover object-center"
                />
                {/* Rich directional scrim for crisp white caption legibility */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-r from-slate-950/55 via-transparent to-transparent"
                />

                {/* Caption Overlay */}
                <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
                  <div className="max-w-xl space-y-1.5 sm:space-y-2 text-white">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/35 px-3 py-1 text-[11px] font-semibold tracking-wider uppercase backdrop-blur-sm">
                      <Icon className="h-3.5 w-3.5 text-emerald-300" />
                      Stage {slide.stageNum} · {slide.label}
                    </span>
                    <h2 className="text-xl font-bold tracking-tight sm:text-3xl leading-tight">
                      {slide.headline}
                    </h2>
                    <p className="hidden text-sm leading-relaxed text-slate-100/90 sm:block">
                      {slide.caption}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Left / Right Controls */}
        <button
          type="button"
          onClick={prev}
          aria-label="Previous stage"
          className="absolute top-1/2 left-3 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/35 text-white backdrop-blur-sm transition-all hover:bg-black/60 sm:left-4"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={next}
          aria-label="Next stage"
          className="absolute top-1/2 right-3 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/35 text-white backdrop-blur-sm transition-all hover:bg-black/60 sm:right-4"
        >
          <ChevronRight className="h-5 w-5" />
        </button>

        {/* Top-Right Pause & Counter */}
        <div className="absolute top-3 right-3 flex items-center gap-2 sm:top-4 sm:right-4">
          <span className="rounded-full border border-white/20 bg-black/35 px-2.5 py-1 font-mono text-[11px] font-semibold text-white backdrop-blur-sm tabular-nums">
            {index + 1} / {SLIDES.length}
          </span>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Resume slideshow' : 'Pause slideshow'}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/35 text-white backdrop-blur-sm transition-colors hover:bg-black/60"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
        </div>
        {/* Subtle Inside-Frame Dots (bottom-right) */}
        <div
          className="absolute right-5 bottom-5 flex items-center gap-1.5 sm:right-7 sm:bottom-7"
          role="tablist"
          aria-label="Choose supply chain stage"
        >
          {SLIDES.map((slide, i) => {
            const active = i === index;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Slide ${i + 1}: ${slide.label}`}
                onClick={() => setIndex(i)}
                className={`h-2 rounded-full transition-all ${
                  active ? 'w-6 bg-emerald-400 shadow-sm' : 'w-2 bg-white/50 hover:bg-white/80'
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
