"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CameraIcon, CardIcon, ClockIcon, GateIcon, HomeIcon, SearchIcon } from "@/components/icons";
import { inputClass, pressClass } from "@/components/ui";
import { ScannerBuffer, timeOf, viewOf, type GateResult, type Sound } from "@/lib/gate";
import { initials } from "@/lib/students";
import { signOut } from "../actions";
import { recordManual, scanCode, type GateReply, type RecentScan } from "./actions";
import { useCamera } from "./use-camera";

const ManualSearch = dynamic(() => import("./manual-search").then((m) => m.ManualSearch), { ssr: false });

// The gate screen: always ready for a handheld scanner, with the camera and Search a tap
// away. Big green, amber and red results, each with its own sound and vibration (FR-5.9).
// Nothing is ever lost silently: without internet the screen says so, and a failed save
// says "Not saved" (FR-5.15).

const IDLE_SIGN_OUT_MS = 30 * 60 * 1000;
const GATE_KEY = "wardwise-gate-name";
const bigButton = `inline-flex min-h-16 min-w-0 items-center justify-center gap-2 rounded-[20px] px-3 text-[18px] font-bold ${pressClass}`;

type Pending =
  | { kind: "scan"; code: string; method: "camera" | "scanner" }
  | { kind: "manual"; studentId: string; reason: string; note: string };

// ---------- Sound and vibration ----------

let audio: AudioContext | null = null;
function wakeAudio() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    audio = null;
  }
}
function tone(freq: number, start: number, length: number, type: OscillatorType) {
  if (!audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, audio.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(0.3, audio.currentTime + start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + start + length);
  osc.connect(gain).connect(audio.destination);
  osc.start(audio.currentTime + start);
  osc.stop(audio.currentTime + start + length + 0.02);
}
/** DESIGN.md: green one short beep and pulse; amber two; red one long low buzz and a long pulse. */
function feedback(sound: Sound) {
  if (sound === "ok") tone(880, 0, 0.12, "sine");
  if (sound === "warn") {
    tone(660, 0, 0.12, "sine");
    tone(660, 0.2, 0.12, "sine");
  }
  if (sound === "error") tone(190, 0, 0.6, "sawtooth");
  try {
    navigator.vibrate?.(sound === "ok" ? 80 : sound === "warn" ? [80, 80, 80] : 450);
  } catch {
    // Some browsers refuse vibration; the sound and colour still say it.
  }
}

// ---------- The screen ----------

export function GateScreen({
  mark,
  schoolName,
  officerName,
  manager,
  signsOutWhenIdle,
  ready,
  initialRecent,
}: {
  mark: React.ReactNode;
  schoolName: string;
  officerName: string;
  manager: boolean;
  signsOutWhenIdle: boolean;
  ready: boolean;
  initialRecent: RecentScan[];
}) {
  const [result, setResult] = useState<GateResult | null>(ready ? null : { state: "not_ready" });
  const [pending, setPending] = useState<Pending | null>(null);
  const [recent, setRecent] = useState(initialRecent);
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(true);
  const [gate, setGate] = useState("Main gate");
  const [searchOpen, setSearchOpen] = useState(false);
  const clearTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastActive = useRef(0);
  const buffer = useRef(new ScannerBuffer());
  const router = useRouter();

  // This device's gate name is remembered on the device (FR-5.14).
  useEffect(() => {
    try {
      const saved = localStorage.getItem(GATE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the device's saved name once
      if (saved) setGate(saved);
    } catch {
      // Private windows may refuse storage; "Main gate" is used.
    }
  }, []);

  const show = useCallback((r: GateResult) => {
    clearTimeout(clearTimer.current);
    setResult(r);
    const v = viewOf(r);
    feedback(v.sound);
    if (v.autoClear) clearTimer.current = setTimeout(() => setResult(null), 3500);
  }, []);

  const submit = useCallback(
    async (run: () => Promise<GateReply>, next: Pending) => {
      lastActive.current = Date.now();
      if (!navigator.onLine) {
        setOnline(false);
        show({ state: "offline" });
        return;
      }
      setBusy(true);
      try {
        const reply = await run();
        setPending(reply.result.state === "confirm_reentry" ? next : null);
        show(reply.result);
        if (reply.recent) setRecent(reply.recent);
      } catch {
        // The request never reached the school's records.
        setPending(null);
        show({ state: navigator.onLine ? "not_saved" : "offline" });
      } finally {
        setBusy(false);
      }
    },
    [show],
  );

  const scan = useCallback(
    (code: string, method: "camera" | "scanner") => {
      if (!ready) return;
      void submit(() => scanCode(code, method, gate), { kind: "scan", code, method });
    },
    [gate, ready, submit],
  );

  const manual = useCallback(
    async (studentId: string, reason: string, note: string) => {
      await submit(() => recordManual(studentId, reason, note, gate), { kind: "manual", studentId, reason, note });
    },
    [gate, submit],
  );

  function confirmReentry() {
    const p = pending;
    if (!p) return;
    void submit(
      p.kind === "scan" ? () => scanCode(p.code, p.method, gate, true) : () => recordManual(p.studentId, p.reason, p.note, gate, true),
      p,
    );
  }

  // The handheld scanner types the code and presses Enter, wherever the focus is.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      wakeAudio();
      lastActive.current = Date.now();
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, dialog[open]")) return;
      const code = buffer.current.push(e.key, e.timeStamp);
      if (code) {
        e.preventDefault();
        scan(code, "scanner");
      }
    }
    document.addEventListener("keydown", onKey);
    document.documentElement.dataset.gateReady = "true";
    return () => {
      document.removeEventListener("keydown", onKey);
      delete document.documentElement.dataset.gateReady;
    };
  }, [scan]);

  // Online and offline (FR-5.15).
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  // A shared gate phone signs itself out after 30 minutes without use (PRD security).
  useEffect(() => {
    if (!signsOutWhenIdle) return;
    lastActive.current = Date.now();
    const touch = () => (lastActive.current = Date.now());
    window.addEventListener("pointerdown", touch);
    const timer = setInterval(async () => {
      if (Date.now() - lastActive.current < IDLE_SIGN_OUT_MS) return;
      clearInterval(timer);
      try {
        await signOut();
      } finally {
        router.replace("/sign-in?idle=1");
      }
    }, 30_000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pointerdown", touch);
    };
  }, [router, signsOutWhenIdle]);

  const { videoRef, on: cameraOn, error: cameraError, start: startCamera, stop: stopCamera } = useCamera((code) => scan(code, "camera"));

  function changeGate(name: string) {
    const clean = name.trim().slice(0, 40) || "Main gate";
    setGate(clean);
    try {
      localStorage.setItem(GATE_KEY, clean);
    } catch {
      // Kept for this visit only.
    }
  }

  return (
    <div className="flex flex-1 flex-col" onPointerDown={wakeAudio}>
      <a
        href="#gate-result"
        className="sr-only z-[70] bg-white font-bold text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:px-4 focus:py-3"
      >
        Skip to the scan result
      </a>
      <header className="app-hero on-brand relative">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 pt-4 sm:px-6">
          {mark}
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[22px] leading-tight text-white">Gate</h1>
            <p className="truncate text-caption text-white/85">
              {schoolName} · {officerName}
            </p>
          </div>
          {manager && (
            <Link href="/today" className={`${heroButton} hidden sm:inline-flex`}>
              <ClockIcon className="h-5 w-5" />
              Today
            </Link>
          )}
          {manager && (
            <Link href="/home" aria-label="Back to home" className={`${heroButton} w-12 px-0`}>
              <HomeIcon className="h-5 w-5" />
            </Link>
          )}
          {!manager && (
            <button
              type="button"
              className={heroButton}
              onClick={async () => {
                await signOut();
                router.replace("/sign-in");
              }}
            >
              Sign out
            </button>
          )}
        </div>
        <div className="mx-auto w-full max-w-6xl px-4 pb-5 pt-3 sm:px-6">
          <GateName gate={gate} onChange={changeGate} />
        </div>
      </header>

      {!online && (
        <p role="alert" className="bg-offline px-4 py-3 text-center font-bold text-on-state">
          No internet. Scans can&apos;t be saved until the connection comes back.
        </p>
      )}

      <main id="content" className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-[minmax(0,1fr)] content-start items-start gap-4 px-4 py-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-label="Scanning" className="space-y-4">
          <div id="gate-result" tabIndex={-1} className="outline-none">
            {result ? (
              <Result
                result={result}
                busy={busy}
                manager={manager}
                onConfirm={confirmReentry}
                onDismiss={() => {
                  setPending(null);
                  setResult(ready ? null : { state: "not_ready" });
                }}
              />
            ) : (
              <Idle busy={busy} cameraOn={cameraOn} />
            )}
          </div>

          {cameraOn && (
            <div className="relative mx-auto aspect-square w-full max-w-[420px] overflow-hidden rounded-[28px] bg-ink shadow-panel">
              <video ref={videoRef} muted playsInline className="h-full w-full object-cover" aria-label="Camera view" />
              <span aria-hidden className="pointer-events-none absolute inset-[18%] rounded-[22px] border-4 border-white/85 shadow-[0_0_0_999px_rgb(0_0_0/0.25)]" />
            </div>
          )}
          {cameraError && (
            <p role="alert" className="rounded-[16px] bg-danger-tint px-4 py-3 font-bold text-danger-ink">
              {cameraError}
            </p>
          )}

          <div className={`grid gap-3 ${ready ? "grid-cols-[repeat(2,minmax(0,1fr))]" : "hidden"}`}>
            <button
              type="button"
              onClick={cameraOn ? stopCamera : startCamera}
              aria-pressed={cameraOn}
              className={`${bigButton} ${cameraOn ? "bg-ink text-white" : "bg-surface text-ink shadow-panel"}`}
            >
              <CameraIcon />
              {cameraOn ? "Stop camera" : "Camera"}
            </button>
            <button type="button" onClick={() => setSearchOpen(true)} className={`${bigButton} bg-surface text-ink shadow-panel`}>
              <SearchIcon />
              Search
            </button>
          </div>
        </section>

        <Recent recent={recent} />
      </main>

      {searchOpen && <ManualSearch open onClose={() => setSearchOpen(false)} onRecord={manual} />}
    </div>
  );
}

// Solid white like the rest of the app (look D), readable on every part of the header.
const heroButton = `inline-flex min-h-12 items-center justify-center gap-2 rounded-[16px] bg-white px-3.5 font-bold text-ink shadow-[0_8px_18px_-10px_rgb(0_0_0/0.5)] hover:bg-[#eef1f4] ${pressClass}`;

// ---------- Ready to scan ----------

function Idle({ busy, cameraOn }: { busy: boolean; cameraOn: boolean }) {
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-[28px] bg-surface p-6 text-center shadow-panel">
      <span className="grid h-20 w-20 place-items-center rounded-[24px] bg-brand-tint text-brand">
        <CardIcon className="h-10 w-10" />
      </span>
      <p role="status" className="font-display text-[26px] leading-tight">
        {busy ? "Checking…" : "Ready to scan"}
      </p>
      <p className="max-w-[34ch] text-body text-ink-muted">
        {cameraOn ? "Hold the card's QR code inside the square." : "Scan a card with the handheld scanner, or tap Camera."}
      </p>
    </div>
  );
}

// ---------- The result ----------

const TONE = {
  green: "bg-success text-on-state",
  amber: "bg-warning text-ink",
  red: "bg-danger text-on-state",
  dark: "bg-offline text-on-state",
} as const;

function StateMark({ tone }: { tone: keyof typeof TONE }) {
  const path =
    tone === "green" ? "M5 12.5l4.5 4.5L19 7.5" : tone === "amber" ? "M12 7v6M12 16.5v.5" : tone === "red" ? "M7 7l10 10M17 7L7 17" : "M4 9a12 12 0 0116 0M7 12.5a7 7 0 0110 0M3 3l18 18";
  return (
    <span aria-hidden className={`grid h-14 w-14 shrink-0 place-items-center rounded-full ${tone === "amber" ? "bg-ink/10" : "bg-white/20"}`}>
      <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
        <path d={path} />
      </svg>
    </span>
  );
}

function Result({
  result,
  busy,
  manager,
  onConfirm,
  onDismiss,
}: {
  result: GateResult;
  busy: boolean;
  manager: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  const v = viewOf(result);
  const s = result.student;
  const onDark = v.tone !== "amber";
  return (
    <div className={`overflow-hidden rounded-[28px] shadow-lift motion-safe:animate-fade-in ${TONE[v.tone]}`}>
      <div role={v.tone === "green" ? "status" : "alert"} className="flex items-center gap-4 p-5 sm:p-6">
        <StateMark tone={v.tone} />
        <div className="min-w-0">
          <p className="font-display text-[26px] leading-tight sm:text-[30px]">{v.headline}</p>
          {v.detail && <p className={`mt-1 text-body ${onDark ? "text-white/90" : "text-ink"}`}>{v.detail}</p>}
        </div>
      </div>

      {s && (
        <div className={`flex items-center gap-4 px-5 pb-5 sm:px-6 ${v.tone === "amber" ? "" : ""}`}>
          {s.photo_url ? (
            // A plain img: the private link expires in minutes, so it must not be cached.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.photo_url} alt="" width={120} height={120} className="h-[120px] w-[120px] shrink-0 rounded-[24px] bg-white object-cover" />
          ) : (
            <span aria-hidden className="grid h-[120px] w-[120px] shrink-0 place-items-center rounded-[24px] bg-white font-display text-[40px] text-ink">
              {initials(s.name)}
            </span>
          )}
          <div className="min-w-0">
            <p className="text-[24px] font-bold leading-tight [overflow-wrap:anywhere]">{s.name}</p>
            {s.class && <p className={`mt-1 text-[18px] ${onDark ? "text-white/90" : "text-ink"}`}>{s.class}</p>}
            {v.tags.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2" aria-label="Notes">
                {v.tags.map((t) => (
                  <li key={t.label} className={`rounded-full px-3 py-1 font-bold ${t.warn ? "bg-warning text-ink" : onDark ? "bg-white/20" : "bg-ink/10"}`}>
                    {t.label}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {v.note && (
        <p className={`mx-5 mb-5 rounded-[16px] px-4 py-3 font-bold sm:mx-6 ${v.note.warn ? "bg-warning text-ink" : "bg-white/20"}`}>{v.note.text}</p>
      )}

      {result.state === "confirm_reentry" ? (
        <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3 bg-ink/10 p-4">
          <button type="button" disabled={busy} onClick={onConfirm} className={`${bigButton} bg-ink text-white`}>
            Yes, let them in
          </button>
          <button type="button" onClick={onDismiss} className={`${bigButton} bg-white text-ink`}>
            No
          </button>
        </div>
      ) : result.state === "not_ready" ? (
        manager && (
          <div className="bg-black/15 p-4">
            <Link href="/settings/times" className={`${bigButton} w-full bg-white text-ink`}>
              Set the school times
            </Link>
          </div>
        )
      ) : (
        !v.autoClear && (
          <div className={`grid gap-3 p-4 ${onDark ? "bg-black/15" : "bg-ink/10"}`}>
            <button type="button" onClick={onDismiss} className={`${bigButton} ${onDark ? "bg-white/20 text-white" : "bg-white text-ink"}`}>
              Next student
            </button>
          </div>
        )
      )}
    </div>
  );
}

// ---------- The last 10 (FR-5.10) ----------

function Recent({ recent }: { recent: RecentScan[] }) {
  return (
    <section aria-labelledby="recent-title" className="rounded-[24px] bg-surface p-4 shadow-panel lg:sticky lg:top-4">
      <h2 id="recent-title" className="px-1 pb-2 text-[18px] font-bold">
        Last 10 scans
      </h2>
      {recent.length === 0 ? (
        <p className="px-1 pb-2 text-body text-ink-muted">Nobody has been scanned today yet.</p>
      ) : (
        <ol className="divide-y divide-line">
          {recent.map((r) => (
            <li key={r.event_id} className="flex items-center gap-3 px-1 py-2.5">
              <span
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-[14px] text-caption font-bold ${
                  r.corrected ? "bg-surface-sunk text-ink" : r.kind === "in" ? "bg-success-tint text-success-ink" : "bg-blue-tint text-blue-ink"
                }`}
              >
                {r.kind === "in" ? "In" : "Out"}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block truncate font-bold ${r.corrected ? "line-through" : ""}`}>{r.full_name}</span>
                <span className="block truncate text-caption text-ink-muted">
                  {[r.class_label, r.method === "manual" ? "Manual" : null, r.is_late ? "Late" : null, r.corrected ? "Cancelled" : null]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <time className="shrink-0 text-caption text-ink-muted" dateTime={r.at}>
                {timeOf(r.at)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// ---------- The gate's name on this device ----------

function GateName({ gate, onChange }: { gate: string; onChange: (name: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} className={heroButton} aria-label={`Gate: ${gate}. Change`}>
        <GateIcon className="h-5 w-5" />
        <span className="max-w-[9rem] truncate">{gate}</span>
      </button>
      <dialog ref={ref} aria-labelledby="gate-name-title" className="app-sheet" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <form
          method="dialog"
          onSubmit={(e) => {
            onChange(String(new FormData(e.currentTarget).get("gate") ?? ""));
          }}
          className="space-y-4"
        >
          <h2 id="gate-name-title" className="text-[21px] font-bold">
            Which gate is this?
          </h2>
          <p className="text-body text-ink-muted">Every scan on this phone or laptop is saved with this name.</p>
          <label className="block">
            <span className="mb-1 block font-bold">Gate name</span>
            <input name="gate" defaultValue={gate} maxLength={40} className={inputClass} />
          </label>
          <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3">
            <button type="button" onClick={() => ref.current?.close()} className={`${bigButton} bg-surface-sunk text-ink`}>
              Cancel
            </button>
            <button type="submit" className={`${bigButton} bg-brand text-on-brand`}>
              Save
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
