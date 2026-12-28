import jsQR from 'jsqr';
import { Camera, FlashlightOff, Flashlight, SwitchCamera } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui';

interface BarcodeDetectorLike {
  detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]>;
}
type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

const SCAN_INTERVAL_MS = 120;
const MAX_FRAME_WIDTH = 640;

function describeCameraError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Izin kamera ditolak. Izinkan kamera di pengaturan browser, atau masukkan kode secara manual.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'Kamera tidak ditemukan di perangkat ini. Masukkan kode secara manual.';
  }
  return 'Kamera tidak dapat dibuka. Masukkan kode secara manual.';
}

/**
 * Pemindai QR berbasis kamera (SCAN-01): senter, ganti kamera, dan pemindaian terus-menerus.
 * Memakai `BarcodeDetector` bawaan browser bila ada, dan `jsQR` sebagai cadangan (iOS/Firefox).
 */
export function QrScanner({
  active,
  onDetect,
}: {
  active: boolean;
  onDetect: (text: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const onDetectRef = useRef(onDetect);
  onDetectRef.current = onDetect;

  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [status, setStatus] = useState<'idle' | 'starting' | 'running' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    const videoEl = videoRef.current;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setError('Kamera tidak tersedia di browser ini (butuh HTTPS atau localhost). Masukkan kode secara manual.');
        return;
      }
      setStatus('starting');
      setError(null);
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());

        const video = videoEl;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const track = stream.getVideoTracks()[0] ?? null;
        trackRef.current = track;
        const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
        setTorchSupported(Boolean(caps.torch));
        setTorchOn(false);
        setStatus('running');

        const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
        const native = Detector ? new Detector({ formats: ['qr_code'] }) : null;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d', { willReadFrequently: true });

        const tick = async () => {
          if (cancelled) return;
          try {
            if (video.readyState >= 2 && video.videoWidth > 0) {
              let text: string | null = null;
              if (native) {
                text = (await native.detect(video))[0]?.rawValue ?? null;
              } else if (canvas && ctx) {
                const scale = Math.min(1, MAX_FRAME_WIDTH / video.videoWidth);
                canvas.width = Math.round(video.videoWidth * scale);
                canvas.height = Math.round(video.videoHeight * scale);
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
                text = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
              }
              if (text) onDetectRef.current(text);
            }
          } catch {
            // Bingkai yang gagal dibaca dilewati; pemindaian berlanjut di bingkai berikutnya.
          }
          timer = window.setTimeout(tick, SCAN_INTERVAL_MS);
        };
        tick();
      } catch (err) {
        if (cancelled) return;
        setStatus('error');
        setError(describeCameraError(err));
      }
    }

    start();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      trackRef.current = null;
      if (videoEl) videoEl.srcObject = null;
      setStatus('idle');
    };
  }, [active, facing]);

  async function toggleTorch() {
    const track = trackRef.current;
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-black">
        <video ref={videoRef} playsInline muted className="h-full w-full object-cover" aria-label="Pratinjau kamera" />
        <canvas ref={canvasRef} className="hidden" />
        {status === 'running' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-2/3 w-2/3 rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
          </div>
        )}
        {status !== 'running' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-sm text-white">
            <Camera className="h-8 w-8" aria-hidden="true" />
            {status === 'starting' && <p>Membuka kamera…</p>}
            {status === 'idle' && !active && <p>Pemindaian dijeda.</p>}
            {status === 'error' && <p role="alert">{error}</p>}
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {torchSupported && (
          <Button
            variant="secondary"
            size="sm"
            onClick={toggleTorch}
            leftIcon={torchOn ? <FlashlightOff className="h-4 w-4" /> : <Flashlight className="h-4 w-4" />}
          >
            {torchOn ? 'Matikan senter' : 'Senter'}
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
          leftIcon={<SwitchCamera className="h-4 w-4" />}
        >
          Ganti kamera
        </Button>
      </div>
    </div>
  );
}
