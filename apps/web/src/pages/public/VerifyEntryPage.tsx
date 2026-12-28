import {
  ArrowRight,
  Camera,
  CameraOff,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Card, Textarea } from '@/components/ui';
import { extractQrPayload } from '@/lib/format';

// Verbatim demo payloads from docs/frontend/08-fixtures-and-demo-states.md (computed with default .env.example QR_HMAC_SECRET)
const SAMPLE_PAYLOADS = [
  {
    label: 'Authentic (Anchored)',
    detail: 'BATCH-2026-001 · At Retailer',
    payload:
      'eyJ2IjoxLCJ0IjoiU0VFREFDVElWRVFSVE9LRU4wMDEiLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDAxIiwiZSI6MTgzMTEwNDAwMH0.wq7fj7Ksg_OW266ZMUdiDHmCPQv9luMqXl_2zq8QSI0',
    tone: 'border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100/70',
  },
  {
    label: 'Authentic (Pending Anchor)',
    detail: 'BATCH-2026-003 · anchored: null',
    payload:
      'eyJ2IjoxLCJ0IjoiU0VFRFVOQU5DSE9SRURRUjAwMDQiLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDA0IiwiZSI6MTgzNTUxMDQwMH0.xZZuQLwxynYXWK6Xo-Tz0XOZA2no8AHon2O3__ZNBw4',
    tone: 'border-sky-200 bg-sky-50/70 text-sky-900 hover:bg-sky-100/70',
  },
  {
    label: 'Sold Terminal',
    detail: 'BATCH-2026-006 · SOLD',
    payload:
      'eyJ2IjoxLCJ0IjoiU0VFRFNPTERRUlRPS0VOMDAwMDciLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDA3IiwiZSI6MTgzODE4ODgwMH0.Rios1ppWm0XwzuCb0ILxOq-nmGRkPqCnOPLnnb_71Zc',
    tone: 'border-blue-200 bg-blue-50/70 text-blue-900 hover:bg-blue-100/70',
  },
  {
    label: 'Revoked / Rotated QR',
    detail: 'reason: REVOKED',
    payload:
      'eyJ2IjoxLCJ0IjoiU0VFRFJPVEFURURRUlRPS04wMDEiLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDAxIiwiZSI6MTgxMjYxNDQwMH0.GTI-VfkJec26bwDYmMO0L3sPlIKnm0L2z5a6H6sHSuo',
    tone: 'border-rose-200 bg-rose-50/70 text-rose-900 hover:bg-rose-100/70',
  },
  {
    label: 'Expired QR',
    detail: 'BATCH-2024-010 · reason: EXPIRED',
    payload:
      'eyJ2IjoxLCJ0IjoiU0VFREVYUElSRURRUlRPS04wMDgiLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDA4IiwiZSI6MTczNTY4OTYwMH0.iJaqLXkzlWFCK1jNFK8IMdYztsRFRKlPDEAmLGW0sT0',
    tone: 'border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-100/70',
  },
  {
    label: 'Tampered Signature',
    detail: 'reason: BAD_SIGNATURE',
    payload:
      'eyJ2IjoxLCJ0IjoiU0VFREFDVElWRVFSVE9LRU4wMDEiLCJiIjoiNDQ0NDQ0NDQtNDQ0NC00NDQ0LTg0NDQtNDQ0NDQ0NDQ0NDAxIiwiZSI6MTgzMTEwNDAwMH0.wq7fj7Ksg_OW266ZMUdiDHmCPQv9luMqXl_2zq8QSI0X',
    tone: 'border-red-200 bg-red-50/70 text-red-900 hover:bg-red-100/70',
  },
  {
    label: 'Malformed Format',
    detail: 'reason: BAD_VERSION',
    payload: 'not-a-valid-payload',
    tone: 'border-slate-200 bg-slate-100/80 text-slate-800 hover:bg-slate-200/70',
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
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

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
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    if (!ctor || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Live QR camera scanning is not supported in this browser. Paste the QR link or payload below instead.',
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScanning(true);
      const detector = new ctor({ formats: ['qr_code'] });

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
          const hits = await detector.detect(video);
          const raw = hits[0]?.rawValue;
          if (raw) {
            const payload = extractQrPayload(raw);
            if (payload) {
              stopCamera();
              navigate(`/v/${encodeURIComponent(payload)}`);
            }
          }
        } catch {
          // Ignore transient frame decode errors
        }
      }, 450);
    } catch {
      setCameraError('Camera access was denied or unavailable. Paste the QR link below instead.');
    }
  }, [navigate, stopCamera]);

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
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <span className="text-sm font-bold tracking-tight">VeriChain Public Verify</span>
          </Link>
          <Link to="/login" className="text-xs font-medium text-slate-600 hover:text-slate-900">
            Partner Sign In
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 space-y-6">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 border border-brand-200">
            <QrCode className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Verify Product Authenticity
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            No account or login required. Scan a product QR code or paste its signed verification
            link below.
          </p>
        </div>

        <Card className="p-6 space-y-5">
          {scanning ? (
            <div className="space-y-3">
              <div className="relative overflow-hidden rounded-xl border border-slate-300 bg-black">
                <video ref={videoRef} className="h-64 w-full object-cover" muted playsInline />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-44 w-44 rounded-xl border-2 border-white/80 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />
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
            <Button
              variant="outline"
              className="w-full border-brand-200 bg-brand-50/50 text-brand-800 hover:bg-brand-50"
              onClick={() => void startCamera()}
              icon={<Camera className="h-4 w-4" />}
            >
              Scan QR with Camera
            </Button>
          )}

          {cameraError && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {cameraError}
            </p>
          )}

          <div className="relative flex items-center">
            <span className="h-px flex-1 bg-slate-200" />
            <span className="px-3 text-xs font-medium text-slate-400 uppercase">or paste</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Textarea
              id="qr-payload"
              label="Verification URL or Signed Payload"
              placeholder="http://localhost:3000/v/eyJ2IjoxLCJ0Ijoi..."
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (error) setError(null);
              }}
              error={error ?? undefined}
              className="font-mono text-xs"
            />
            <Button type="submit" className="w-full" size="lg">
              Verify Product
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        </Card>

        <Card className="p-6">
          <h2 className="text-sm font-semibold text-slate-900">Sample Verification Passports</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Explore how VeriChain renders authentic, pending-anchor, sold, expired, revoked, and
            tampered product codes.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {SAMPLE_PAYLOADS.map((sample) => (
              <Link
                key={sample.label}
                to={`/v/${encodeURIComponent(sample.payload)}`}
                className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 transition-colors ${sample.tone}`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold">{sample.label}</p>
                  <p className="truncate text-[11px] opacity-80">{sample.detail}</p>
                </div>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-70" />
              </Link>
            ))}
          </div>
        </Card>
      </main>
    </div>
  );
}
