import jsQR from 'jsqr';
import {
  AlertOctagon,
  ArrowRight,
  Camera,
  CameraOff,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  ClockAlert,
  HelpCircle,
  Link2,
  Lock,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Card, Skeleton, Textarea } from '@/components/ui';
import { api, type PublicSampleItem } from '@/lib/api';
import { extractQrPayload } from '@/lib/format';

interface SampleStyle {
  icon: typeof CheckCircle2;
  iconCls: string;
  borderCls: string;
  tagCls: string;
}

const SAMPLE_STYLES: Record<string, SampleStyle> = {
  activeAnchored: {
    icon: CheckCircle2,
    iconCls: 'bg-emerald-100 text-emerald-700',
    borderCls: 'border-emerald-200 hover:border-emerald-400 hover:bg-emerald-50/40',
    tagCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  activeUnanchored: {
    icon: Link2,
    iconCls: 'bg-sky-100 text-sky-700',
    borderCls: 'border-sky-200 hover:border-sky-400 hover:bg-sky-50/40',
    tagCls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  sold: {
    icon: ShoppingBag,
    iconCls: 'bg-blue-100 text-blue-700',
    borderCls: 'border-blue-200 hover:border-blue-400 hover:bg-blue-50/40',
    tagCls: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  recalled: {
    icon: AlertOctagon,
    iconCls: 'bg-red-100 text-red-700',
    borderCls: 'border-red-300 hover:border-red-500 hover:bg-red-50/50',
    tagCls: 'bg-red-600 text-white border-red-700',
  },
  revoked: {
    icon: ShieldX,
    iconCls: 'bg-rose-100 text-rose-700',
    borderCls: 'border-rose-200 hover:border-rose-400 hover:bg-rose-50/40',
    tagCls: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  expired: {
    icon: ClockAlert,
    iconCls: 'bg-amber-100 text-amber-700',
    borderCls: 'border-amber-200 hover:border-amber-400 hover:bg-amber-50/40',
    tagCls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  tampered: {
    icon: ShieldAlert,
    iconCls: 'bg-red-100 text-red-700',
    borderCls: 'border-red-200 hover:border-red-400 hover:bg-red-50/40',
    tagCls: 'bg-red-50 text-red-700 border-red-200',
  },
  malformed: {
    icon: HelpCircle,
    iconCls: 'bg-slate-200 text-slate-700',
    borderCls: 'border-slate-200 hover:border-slate-400 hover:bg-slate-100/70',
    tagCls: 'bg-slate-100 text-slate-700 border-slate-300',
  },
};

const DEFAULT_SAMPLE_STYLE: SampleStyle = {
  icon: HelpCircle,
  iconCls: 'bg-slate-100 text-slate-700',
  borderCls: 'border-slate-200 hover:border-slate-400 hover:bg-slate-50',
  tagCls: 'bg-slate-100 text-slate-700 border-slate-300',
};

const FAQS = [
  {
    q: 'Why do customers not need an account or login?',
    a: 'All consumer verification actions are read-only. You scan a QR code, inspect product authenticity and origin, and view the custody journey without sharing personal data, emails, or creating a password.',
  },
  {
    q: 'What does "Blockchain anchor pending" mean?',
    a: 'Every custody event is immediately SHA-256 hash-chained inside an append-only ledger. New events wait briefly in the anchor queue until the next Merkle root is committed on-chain.',
  },
  {
    q: 'What should I do if a product shows Revoked, Expired, or Bad Signature?',
    a: 'Do not consume or distribute the item until verified. Check the printed batch number and expiry date on the physical box, and contact the retailer or manufacturer directly.',
  },
];

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorCtor {
  new (opts?: { formats?: string[] }): BarcodeDetectorLike;
}

export function VerifyEntryPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'paste' | 'camera'>('paste');
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [samples, setSamples] = useState<PublicSampleItem[]>([]);
  const [samplesLoading, setSamplesLoading] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const [decoderMode, setDecoderMode] = useState<'native' | 'jsqr' | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = (await api.public.samples()) as { data?: PublicSampleItem[] };
        if (active && Array.isArray(res.data)) {
          setSamples(res.data);
        }
      } catch {
        // Leave sample section hidden if samples endpoint is unavailable or disabled.
      } finally {
        if (active) setSamplesLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const validSamples = useMemo(
    () => samples.filter((item) => item.category === 'valid'),
    [samples],
  );
  const warningSamples = useMemo(
    () => samples.filter((item) => item.category === 'warning'),
    [samples],
  );

  const extracted = useMemo(() => extractQrPayload(input), [input]);
  const looksSignedPayload = useMemo(
    () => /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(extracted),
    [extracted],
  );

  const stopCamera = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setScanning(false);
    setDecoderMode(null);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const handleDecodedValue = useCallback(
    (raw: string) => {
      const payload = extractQrPayload(raw);
      if (payload) {
        stopCamera();
        navigate(`/v/${encodeURIComponent(payload)}`);
      }
    },
    [navigate, stopCamera],
  );

  const startCamera = useCallback(async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera access is not available in this browser context. Switch to "Paste Link" to verify immediately.',
      );
      return;
    }
    const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    const useNative = Boolean(ctor);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setDecoderMode(useNative ? 'native' : 'jsqr');
      setScanning(true);
      const detector = ctor ? new ctor({ formats: ['qr_code'] }) : null;

      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 0);

      timerRef.current = window.setInterval(async () => {
        const video = videoRef.current;
        if (!video || video.readyState < 2) return;
        try {
          if (detector) {
            const hits = await detector.detect(video);
            const raw = hits[0]?.rawValue;
            if (raw) {
              handleDecodedValue(raw);
            }
            return;
          }
          // Cross-browser fallback via jsQR for Firefox / Safari where BarcodeDetector is absent.
          const canvas = canvasRef.current;
          if (!canvas || video.videoWidth === 0 || video.videoHeight === 0) return;
          const targetWidth = Math.min(640, video.videoWidth);
          const scale = targetWidth / video.videoWidth;
          const targetHeight = Math.round(video.videoHeight * scale);
          if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
            canvas.width = targetWidth;
            canvas.height = targetHeight;
          }
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
          const frame = ctx.getImageData(0, 0, targetWidth, targetHeight);
          const decoded = jsQR(frame.data, frame.width, frame.height, {
            inversionAttempts: 'attemptBoth',
          });
          if (decoded?.data) {
            handleDecodedValue(decoded.data);
          }
        } catch {
          // Ignore transient frame decode errors
        }
      }, 350);
    } catch {
      setCameraError('Camera access was denied or unavailable. Switch to "Paste Link" instead.');
    }
  }, [handleDecodedValue, stopCamera]);

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setInput(text);
        setError(null);
      }
    } catch {
      setError('Clipboard read was blocked by the browser. Paste manually with Ctrl+V / Cmd+V.');
    }
  };

  const handleModeSwitch = (next: 'paste' | 'camera') => {
    if (next === 'paste') {
      stopCamera();
    }
    setMode(next);
    setError(null);
    setCameraError(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const payload = extractQrPayload(input);
    if (!payload) {
      setError('Paste a signed QR payload or full /v/... verification URL.');
      return;
    }
    setError(null);
    navigate(`/v/${encodeURIComponent(payload)}`);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Matching Dark Trust Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-gradient-to-r from-slate-950 via-slate-900 to-teal-950 text-white shadow-sm">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm ring-1 ring-emerald-400/30">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-tight">VeriChain</span>
              <span className="hidden text-[10px] font-medium tracking-wider text-emerald-300/80 uppercase sm:block">
                Public Verification
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/" className="text-xs font-medium text-slate-300 hover:text-white">
              Home
            </Link>
            <Link
              to="/login"
              className="inline-flex h-8 items-center rounded-lg bg-white px-3 text-xs font-semibold text-slate-900 hover:bg-slate-100"
            >
              Partner Sign In
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Band */}
      <section className="bg-grid-slate relative overflow-hidden border-b border-slate-200 bg-white/80">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/2 h-64 w-96 -translate-x-1/2 rounded-full bg-brand-200/40 blur-3xl"
        />
        <div className="relative mx-auto max-w-3xl px-4 py-10 text-center sm:px-6 sm:py-12">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
            <Sparkles className="h-3.5 w-3.5" />
            No Account Required · Instant Cryptographic Check
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Verify Product Authenticity
          </h1>
          <p className="mx-auto mt-2.5 max-w-xl text-sm leading-relaxed text-slate-600">
            Scan the QR label on your packaging or paste its signed verification link to inspect
            origin, shelf-life, custody history, and blockchain proof.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs">
            {[
              { icon: Lock, text: 'HMAC-SHA256 Signed' },
              { icon: ShieldCheck, text: 'Zero Tracking / No Cookies' },
              { icon: Link2, text: 'Merkle Proof Backed' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <span
                  key={item.text}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 shadow-2xs"
                >
                  <Icon className="h-3.5 w-3.5 text-brand-600" />
                  {item.text}
                </span>
              );
            })}
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        {/* Main Interactive Verifier Card */}
        <Card className="mx-auto max-w-2xl overflow-hidden border-slate-200 shadow-lg shadow-slate-200/60">
          {/* Segmented Mode Tabs */}
          <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50/80 p-1.5 gap-1.5">
            <button
              type="button"
              onClick={() => handleModeSwitch('paste')}
              className={`inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-all sm:text-sm ${
                mode === 'paste'
                  ? 'bg-white text-brand-800 shadow-xs ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ClipboardPaste className="h-4 w-4 shrink-0" />
              <span className="sm:hidden">Paste Link</span>
              <span className="hidden sm:inline">Paste Link or Payload</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('camera')}
              className={`inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-all sm:text-sm ${
                mode === 'camera'
                  ? 'bg-white text-brand-800 shadow-xs ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="h-4 w-4 shrink-0" />
              <span className="sm:hidden">Camera Scan</span>
              <span className="hidden sm:inline">Scan with Camera</span>
            </button>
          </div>

          <div className="p-6">
            {mode === 'paste' ? (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="qr-payload"
                      className="text-sm font-medium text-slate-700"
                    >
                      Verification URL or Signed Payload
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handlePasteClipboard()}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <ClipboardPaste className="h-3 w-3" />
                        Paste
                      </button>
                      {input && (
                        <button
                          type="button"
                          onClick={() => {
                            setInput('');
                            setError(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-red-50 hover:text-red-700"
                        >
                          <X className="h-3 w-3" />
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <Textarea
                    id="qr-payload"
                    placeholder="https://…/v/eyJ2IjoxLCJ0Ijoi…  or paste raw signed payload"
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      if (error) setError(null);
                    }}
                    error={error ?? undefined}
                    className="min-h-[104px] font-mono text-xs"
                  />
                </div>

                {/* Live format feedback pill */}
                {extracted && (
                  <div
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                      looksSignedPayload
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-amber-200 bg-amber-50 text-amber-900'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      {looksSignedPayload ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          Signed payload format detected — ready to verify
                        </>
                      ) : (
                        <>
                          <HelpCircle className="h-3.5 w-3.5 shrink-0" />
                          Input does not look like a signed v1 payload — server will confirm
                        </>
                      )}
                    </span>
                  </div>
                )}

                <Button type="submit" className="w-full" size="lg">
                  Verify Product Now
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            ) : (
              <div className="space-y-4">
                {scanning ? (
                  <div className="space-y-3">
                    <div className="relative overflow-hidden rounded-xl border-2 border-brand-500 bg-black">
                      <video
                        ref={videoRef}
                        className="h-64 w-full object-cover"
                        muted
                        playsInline
                      />
                      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
                      {decoderMode && (
                        <span className="absolute top-2.5 right-2.5 rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-medium text-emerald-200 backdrop-blur-xs">
                          {decoderMode === 'native' ? 'Native detector' : 'jsQR fallback'}
                        </span>
                      )}
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="relative h-44 w-44 rounded-xl border-2 border-white/85 shadow-[0_0_0_999px_rgba(0,0,0,0.45)]">
                          <span className="animate-scan-beam absolute inset-x-1 top-1 h-0.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                        </div>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={stopCamera}
                      icon={<CameraOff className="h-4 w-4" />}
                    >
                      Stop Camera
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
                    <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 border border-brand-200">
                      <QrCode className="h-7 w-7" />
                    </div>
                    <p className="text-sm font-semibold text-slate-900">
                      Point your camera at the batch QR label
                    </p>
                    <p className="mt-1 max-w-xs text-xs text-slate-500">
                      Uses native BarcodeDetector when available with a built-in jsQR fallback for
                      Firefox and Safari. Video frames never leave your device.
                    </p>
                    <Button
                      className="mt-4"
                      onClick={() => void startCamera()}
                      icon={<Camera className="h-4 w-4" />}
                    >
                      Enable Camera Scanner
                    </Button>
                  </div>
                )}

                {cameraError && (
                  <div className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
                    <span>{cameraError}</span>
                    <button
                      type="button"
                      onClick={() => handleModeSwitch('paste')}
                      className="font-semibold underline shrink-0"
                    >
                      Switch to Paste Link
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </Card>

        {/* 3-Step Mini Explainer */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            {
              step: '01',
              title: 'Scan or Paste Code',
              desc: 'Read the batch QR label or paste its full /v/… verification URL directly.',
            },
            {
              step: '02',
              title: 'Cryptographic Check',
              desc: 'The server runs a timing-safe HMAC check, status check, and expiry check.',
            },
            {
              step: '03',
              title: 'Inspect Origin & Proof',
              desc: 'See manufacturer origin, full custody journey, and Merkle root anchor status.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="flex items-start gap-3.5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 font-mono text-xs font-bold text-brand-700 border border-brand-200">
                {item.step}
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">{item.title}</h2>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            </div>
          ))}
        </section>

        {/* Categorized Sample Verification Passports (fetched live with server's QR_HMAC_SECRET) */}
        {(samplesLoading || samples.length > 0) && (
          <section className="space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Sample Verification Passports</h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Click any card to experience how VeriChain renders authentic outcomes and consumer
                safety warnings.
              </p>
            </div>

            {samplesLoading ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-36 w-full rounded-xl" />
                ))}
              </div>
            ) : (
              <>
                {validSamples.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-[11px] font-semibold tracking-wider text-emerald-700 uppercase">
                      Authentic &amp; Valid Outcomes
                    </p>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      {validSamples.map((sample) => {
                        const style = SAMPLE_STYLES[sample.key] ?? DEFAULT_SAMPLE_STYLE;
                        const Icon = style.icon;
                        return (
                          <Link
                            key={sample.key}
                            to={`/v/${encodeURIComponent(sample.payload)}`}
                            className={`group flex flex-col rounded-xl border bg-white p-4 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md ${style.borderCls}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${style.iconCls}`}
                              >
                                <Icon className="h-4.5 w-4.5" />
                              </span>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style.tagCls}`}
                              >
                                {sample.tag}
                              </span>
                            </div>
                            <h3 className="mt-3 text-sm font-semibold text-slate-900 group-hover:text-brand-800">
                              {sample.label}
                            </h3>
                            <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                              {sample.batch}
                            </p>
                            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                              {sample.detail}
                            </p>
                            <span className="mt-auto pt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                              Inspect passport
                              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}

                {warningSamples.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-[11px] font-semibold tracking-wider text-rose-700 uppercase">
                      Negative &amp; Safety Warning States
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                      {warningSamples.map((sample) => {
                        const style = SAMPLE_STYLES[sample.key] ?? DEFAULT_SAMPLE_STYLE;
                        const Icon = style.icon;
                        return (
                          <Link
                            key={sample.key}
                            to={`/v/${encodeURIComponent(sample.payload)}`}
                            className={`group flex flex-col rounded-xl border bg-white p-4 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md ${style.borderCls}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${style.iconCls}`}
                              >
                                <Icon className="h-4.5 w-4.5" />
                              </span>
                              <span
                                className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${style.tagCls}`}
                              >
                                {sample.tag}
                              </span>
                            </div>
                            <h3 className="mt-3 text-sm font-semibold text-slate-900">
                              {sample.label}
                            </h3>
                            <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                              {sample.batch}
                            </p>
                            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                              {sample.detail}
                            </p>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* Consumer FAQ Accordion */}
        <Card className="overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Frequently Asked Questions</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {FAQS.map((faq, idx) => {
              const open = openFaq === idx;
              return (
                <div key={faq.q}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenFaq(open ? null : idx)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left text-sm font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <span>{faq.q}</span>
                    {open ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                  </button>
                  {open && (
                    <p className="px-5 pb-4 text-xs leading-relaxed text-slate-600">{faq.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      </main>

      <footer className="border-t border-white/10 bg-slate-950 py-5 text-center text-xs text-slate-400">
        VeriChain — Blockchain-Based Supply Chain Tracking System
      </footer>
    </div>
  );
}
