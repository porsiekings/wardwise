import type { ReactNode } from "react";

// The pieces of Wardwise drawn as objects: an ID card, a parent's phone, the live dashboard, a
// report card, a gate scanner. Plain HTML and CSS (no images to download), so the page stays fast
// on a slow phone. Every child, number and school is invented (CLAUDE.md rule 6). These are
// pictures: the figures that hold them carry the description, and the pieces are hidden from
// screen readers.

/** A QR-like pattern: the three corner squares of a real QR code and a fixed scatter of dots. */
function qrPath(size = 21) {
  const finder = (x: number, y: number) => x < 8 && y < 8;
  const inFinder = (x: number, y: number) => finder(x, y) || finder(size - 1 - x, y) || finder(x, size - 1 - y);
  let seed = 7;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let d = "";
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (inFinder(x, y) || next() < 0.52) continue;
      d += `M${x} ${y}h1v1h-1z`;
    }
  }
  for (const [cx, cy] of [[0, 0], [size - 7, 0], [0, size - 7]]) {
    d += `M${cx} ${cy}h7v7h-7zM${cx + 1} ${cy + 1}v5h5v-5zM${cx + 2} ${cy + 2}h3v3h-3z`;
  }
  return d;
}
const QR = qrPath();

/** The QR drawing, written into the page once; every card shows it with <use>. */
export function QrSymbol() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute">
      <symbol id="ww-qr" viewBox="-1 -1 23 23">
        <path d={QR} fill="currentColor" fillRule="evenodd" />
      </symbol>
    </svg>
  );
}

export function Qr({ className }: { className?: string }) {
  return (
    <svg viewBox="-1 -1 23 23" className={className} shapeRendering="crispEdges" aria-hidden="true">
      <use href="#ww-qr" />
    </svg>
  );
}

function Ticks() {
  return (
    <svg viewBox="0 0 18 12" className="h-3 w-[18px]" fill="none" stroke="#53bdeb" strokeWidth="1.8" aria-hidden="true">
      <path d="M1 6.5 4.5 10 11 2M7 8.5 8.5 10 15 2" />
    </svg>
  );
}

export function IdCard({ name = "Amaka Obi", cls = "JSS 2A", initials = "AO", scan = false }) {
  return (
    <div className="obj-card">
      <div className="obj-card-top">
        <span className="front-display text-[14px]">Your School</span>
        <span className="text-[14px] opacity-75">Student ID</span>
      </div>
      <div className="flex items-end justify-between gap-3 p-4">
        <div className="min-w-0">
          <span className="front-display obj-avatar">{initials}</span>
          <span className="mt-3 block truncate text-[18px] font-bold leading-tight">{name}</span>
          <span className="block text-[14px] text-[#5d6470]">{cls}</span>
        </div>
        <span className="relative block w-[44%] shrink-0 text-[#16181c]">
          <Qr className="block w-full" />
          {scan && <span className="scan-line" />}
        </span>
      </div>
      <span className="obj-sheen" />
    </div>
  );
}

export function Phone({ children }: { children: ReactNode }) {
  return (
    <div className="obj-phone">
      <div className="obj-phone-screen">
        <div className="flex items-center gap-2 bg-[#1f2c33] px-3 pb-2 pt-5 text-white">
          <span className="front-display flex h-8 w-8 items-center justify-center rounded-full bg-[#f5b700] text-[14px] text-[#16181c]">
            Y
          </span>
          <span className="text-[14px] font-bold">Your School</span>
        </div>
        <div className="obj-chat flex flex-1 flex-col gap-2 p-2.5">
          <span className="self-center rounded-md bg-white/80 px-2 text-[14px] text-[#54656f]">Today</span>
          {children}</div>
      </div>
      <span className="obj-sheen" />
    </div>
  );
}

export function Bubble({ text, time }: { text: string; time: string }) {
  return (
    <span className="obj-bubble">
      <span className="block text-[14px] leading-snug">{text}</span>
      <span className="mt-0.5 flex items-center justify-end gap-1 text-[14px] text-[#667781]">
        {time}
        <Ticks />
      </span>
    </span>
  );
}

const STATS = [
  { label: "In", value: "412", tone: "text-[#3ccf7e]" },
  { label: "Late", value: "9", tone: "text-[#f5b700]" },
  { label: "Absent", value: "3", tone: "text-[#ff8a80]" },
];
const BARS = [96, 78, 100, 64, 90, 82, 98];

export function Dashboard() {
  return (
    <div className="obj-glass p-4">
      <div className="flex items-center justify-between">
        <span className="front-display text-[14px] text-white">Today</span>
        <span className="flex items-center gap-1.5 text-[14px] text-white/70">
          <span className="live-dot" /> Live
        </span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {STATS.map((s) => (
          <span key={s.label} className="rounded-xl bg-white/[0.06] px-2.5 py-2">
            <span className={`front-display block text-[22px] leading-none ${s.tone}`}>{s.value}</span>
            <span className="mt-1 block text-[14px] text-white/70">{s.label}</span>
          </span>
        ))}
      </div>
      <div className="mt-3 flex h-14 items-end gap-1.5">
        {BARS.map((b, i) => (
          <span key={i} className="flex-1 rounded-t-[4px] bg-gradient-to-t from-[#1e7a4e] to-[#3ccf7e]" style={{ height: `${b}%` }} />
        ))}
      </div>
      <span className="mt-1.5 block text-[14px] text-white/60">Attendance by class</span>
    </div>
  );
}

export function ReportCard() {
  return (
    <div className="obj-paper p-4">
      <span className="front-display block text-[14px]">First term report</span>
      <span className="mt-0.5 block text-[14px] text-[#5d6470]">Amaka Obi, JSS 2A</span>
      {[
        ["Mathematics", "A"],
        ["English", "B"],
        ["Basic Science", "A"],
      ].map(([s, g]) => (
        <span key={s} className="mt-2 flex items-baseline justify-between border-b border-[#d9d4cb] pb-1 text-[14px]">
          {s}
          <span className="front-display text-[18px] leading-none text-[#b3261e]">{g}</span>
        </span>
      ))}
      <span className="chip chip-soon mt-3">Coming soon</span>
    </div>
  );
}

/** The gate scanner's screen, in one of three moments: waiting, saved, parent told. */
export function GateScreen() {
  return (
    <div className="obj-tablet">
      <div className="obj-tablet-screen">
        <div className="gate-state gate-wait">
          <span className="gate-frame">
            <Qr className="w-[70%] text-white/90" />
            <span className="scan-line" />
          </span>
          <span className="mt-4 text-[16px] font-bold text-white">Scan a student&apos;s card</span>
        </div>
        <div className="gate-state gate-saved">
          <span className="block bg-[#1b7f44] px-5 py-4 text-white">
            <span className="front-display block text-[22px]">Checked in</span>
            <span className="block text-[14px]">7:31 am, on time</span>
          </span>
          <span className="flex flex-1 flex-col items-center justify-center gap-2 text-[#16181c]">
            <span className="front-display obj-avatar obj-avatar-lg">AO</span>
            <span className="text-[20px] font-bold">Amaka Obi</span>
            <span className="text-[14px] text-[#5d6470]">JSS 2A</span>
          </span>
        </div>
      </div>
    </div>
  );
}
