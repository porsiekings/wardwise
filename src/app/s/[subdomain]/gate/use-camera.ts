"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Reads QR codes from the phone or tablet camera (FR-5.2). Uses the browser's own reader
// where there is one (most Android phones); otherwise loads a small reader only when the
// camera is switched on, so the gate screen itself stays light on slow data.

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
declare global {
  interface Window {
    BarcodeDetector?: new (opts: { formats: string[] }) => Detector;
  }
}

/** The same code seen again within this time is the same card still in view, not a new scan. */
const SAME_CARD_MS = 4000;

export function useCamera(onCode: (code: string) => void) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const loop = useRef(0);
  const seen = useRef({ code: "", at: 0 });
  const handler = useRef(onCode);
  const [on, setOn] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    handler.current = onCode;
  }, [onCode]);

  const stop = useCallback(() => {
    cancelAnimationFrame(loop.current);
    loop.current = 0;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setOn(false);
  }, []);

  const start = useCallback(async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser can't use the camera. Use a handheld scanner or Search.");
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
        audio: false,
      });
    } catch {
      setError("The camera is blocked. Allow the camera for this site in the browser's settings, or use Search.");
      return;
    }
    setOn(true);
  }, []);

  // Once the video element is on screen, attach the camera and start reading.
  useEffect(() => {
    const video = videoRef.current;
    if (!on || !video || !stream.current) return;
    video.srcObject = stream.current;
    void video.play().catch(() => undefined);

    let cancelled = false;
    let detect: ((v: HTMLVideoElement) => Promise<string | null>) | null = null;
    let lastRead = 0;

    async function prepare() {
      if (window.BarcodeDetector) {
        try {
          const d = new window.BarcodeDetector({ formats: ["qr_code"] });
          detect = async (v) => (await d.detect(v))[0]?.rawValue ?? null;
          return;
        } catch {
          // Fall back to the small reader below.
        }
      }
      const { default: jsQR } = await import("jsqr");
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      detect = async (v) => {
        if (!ctx || !v.videoWidth) return null;
        const scale = Math.min(1, 640 / v.videoWidth);
        canvas.width = Math.round(v.videoWidth * scale);
        canvas.height = Math.round(v.videoHeight * scale);
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        return jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data ?? null;
      };
    }

    async function tick(now: number) {
      if (cancelled) return;
      if (detect && now - lastRead > 150 && video!.readyState >= 2) {
        lastRead = now;
        try {
          const code = await detect(video!);
          const t = Date.now();
          if (code && (code !== seen.current.code || t - seen.current.at > SAME_CARD_MS)) {
            seen.current = { code, at: t };
            handler.current(code);
          } else if (code) {
            seen.current.at = t;
          }
        } catch {
          // A frame that can't be read is skipped.
        }
      }
      loop.current = requestAnimationFrame(tick);
    }

    void prepare().then(() => {
      if (!cancelled) loop.current = requestAnimationFrame(tick);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(loop.current);
    };
  }, [on]);

  // Switch the camera off when leaving the page.
  useEffect(() => stop, [stop]);

  return { videoRef, on, error, start, stop };
}
