"use client";

// The interactive parts of the public school website (Version 4 design).
// Each is small and self-contained, and every movement respects "reduce motion".
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

const prefersStill = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Hero: a stack of photo prints you can flick through ----------

export function PrintStack({ prints, tapes }: { prints: { url: string; caption: string }[]; tapes: string[] }) {
  const angles = [-4, 3, -2, 5];
  const [order, setOrder] = useState(() => prints.map((_, i) => i));
  const [leaving, setLeaving] = useState<number | null>(null);
  const startX = useRef<number | null>(null);
  // The prints underneath are hidden by the top one, so their photos wait until the page
  // has loaded: on slow data the top photo gets the whole connection.
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    const show = () => setShowAll(true);
    if (document.readyState === "complete") show();
    else window.addEventListener("load", show, { once: true });
    return () => window.removeEventListener("load", show);
  }, []);

  const flick = useCallback(() => {
    if (leaving !== null || prints.length < 2) return;
    setLeaving(order[0]);
    setTimeout(() => {
      setOrder((o) => [...o.slice(1), o[0]]);
      setLeaving(null);
    }, prefersStill() ? 0 : 450);
  }, [leaving, order, prints.length]);

  return (
    <div
      className="stack"
      onPointerDown={(e) => (startX.current = e.clientX)}
      onPointerUp={(e) => {
        if (startX.current !== null && Math.abs(e.clientX - startX.current) > 40) flick();
        startX.current = null;
      }}
    >
      {prints.map((p, i) => {
        const pos = order.indexOf(i);
        return (
          <figure
            key={p.url}
            className={`print ${leaving === i ? "gone" : ""}`}
            style={{ zIndex: 10 - pos, transform: `rotate(${angles[(i + pos) % 4]}deg) translateY(${pos * 6}px)` }}
            aria-hidden={pos !== 0}
          >
            <span className="tape" style={{ background: tapes[i % tapes.length] }} />
            <div className="photo">
              {(i === 0 || showAll) && (
                <Image
                  src={p.url}
                  alt={p.caption}
                  fill
                  preload={i === 0}
                  fetchPriority={i === 0 ? "high" : "low"}
                  sizes="(min-width: 860px) 45vw, 90vw"
                  className="object-cover"
                />
              )}
            </div>
            <figcaption>{p.caption}</figcaption>
          </figure>
        );
      })}
      {prints.length > 1 && (
        <button type="button" className="btn stack-btn" onClick={flick}>
          Next photo
        </button>
      )}
    </div>
  );
}

// ---------- Safe arrivals: the moving gate scene ----------

const MOMENTS = [
  { mode: "in", label: "Arrival", screen: "Checked in", at: "7:42 am", clock: "7:42", text: "Tolu arrived at school" },
  { mode: "out", label: "Home time", screen: "Checked out", at: "3:34 pm", clock: "3:34", text: "Tolu left school" },
] as const;

export function SafeScene({ schoolName, shortName }: { schoolName: string; shortName: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const [m, setM] = useState(0);
  const [phase, setPhase] = useState<string[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const busy = useRef(false);
  const k = MOMENTS[m];

  const play = useCallback((which: number) => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setM(which);
    const mode = MOMENTS[which].mode;
    if (prefersStill()) {
      setPhase(["card-in", `ok-${mode}`, "done", "told"]);
      return;
    }
    busy.current = true;
    setPhase([]);
    const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
    at(50, () => setPhase(["card-in"]));
    at(1000, () => setPhase(["card-in", "scanning"]));
    at(2650, () => setPhase(["card-in", "scanning", `ok-${mode}`, "done"]));
    at(3200, () => setPhase(["card-in", `ok-${mode}`, "done", "told"]));
    at(5600, () => {
      setPhase([`ok-${mode}`, "done", "told"]);
      busy.current = false;
    });
  }, []);

  // Plays by itself while on screen, alternating arrival and home time.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let next = 0;
    let loop: ReturnType<typeof setInterval> | null = null;
    const observer = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !loop) {
          play(next);
          next = (next + 1) % 2;
          if (!prefersStill()) {
            loop = setInterval(() => {
              if (!busy.current) {
                play(next);
                next = (next + 1) % 2;
              }
            }, 7500);
          }
        } else if (!e.isIntersecting && loop) {
          clearInterval(loop);
          loop = null;
        }
      },
      { threshold: 0.4 },
    );
    observer.observe(el);
    const pending = timers.current;
    return () => {
      observer.disconnect();
      if (loop) clearInterval(loop);
      pending.forEach(clearTimeout);
    };
  }, [play]);

  const done = phase.includes("done");
  return (
    <div className="safe-scene">
      <div
        ref={stage}
        className={`stage ${phase.join(" ")}`}
        role="img"
        aria-label={`Animation: a student's ID card is scanned at the ${shortName} gate, and the parent's phone shows the message "${k.text}, today, ${k.at}".`}
      >
        <span className="floaty" style={{ left: "58%", top: "6%", width: 22, height: 22, background: "var(--gold)" }} />
        <span className="floaty" style={{ left: "50%", top: "70%", width: 16, height: 16, background: "var(--red)", borderRadius: "50%", animationDelay: "-3s" }} />
        <span className="floaty" style={{ left: "3%", top: "78%", width: 18, height: 18, background: "var(--blue)", animationDelay: "-5s" }} />
        <span className="floaty" style={{ left: "90%", top: "90%", width: 14, height: 14, background: "#2BB673", borderRadius: "50%", animationDelay: "-1s" }} />
        <span className="path" />
        <div className="scanner" aria-hidden>
          <div className="screen">
            {done ? k.screen : "Ready"}
            <small>{done ? k.at : "Tap card here"}</small>
          </div>
          <div className="window">
            <span className="beam" />
          </div>
        </div>
        <div className="idcard" aria-hidden>
          <div className="top">{schoolName}</div>
          <div className="body">
            <span className="face">TA</span>
            <span className="who">
              Tolu A.<small>JSS 2B</small>
            </span>
            <svg viewBox="0 0 7 7" shapeRendering="crispEdges">
              <rect width="7" height="7" fill="#fff" />
              <path fill="#13202F" d="M0 0h3v3H0zM4 0h3v3H4zM0 4h3v3H0zM4 4h1v1H4zM6 4h1v2H6zM4 6h2v1H4zM5 5h1v1H5z" />
              <path fill="#fff" d="M1 1h1v1H1zM5 1h1v1H5zM1 5h1v1H1z" />
            </svg>
          </div>
        </div>
        <div className="tick" aria-hidden>
          <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </div>
        <span className="ring" aria-hidden />
        <span className="ring" aria-hidden />
        <div className="phone" aria-hidden>
          <div className="clockface">{k.clock}</div>
          <div className="msg">
            <span className="app">
              <i />
              {shortName}
            </span>
            {k.text}
            <small>Today, {k.at}</small>
          </div>
        </div>
      </div>
      <div className="stage-bar">
        <span>{k.label}</span>
        <button type="button" className="btn btn-gold-shadow" onClick={() => play((m + 1) % 2)}>
          Scan the card
        </button>
      </div>
    </div>
  );
}

// ---------- A day at ...: tap a time ----------

export function DayTabs({
  items,
  shortName,
}: {
  items: { time: string; label: string; title: string; text: string; url: string | null }[];
  shortName: string;
}) {
  const [at, setAt] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const d = items[at];
  const msg = at === 0 ? `arrived at ${shortName}` : at === items.length - 1 ? `left ${shortName}` : null;

  return (
    <>
      <div className="times" role="tablist" aria-label="Times of the day">
        {items.map((it, i) => (
          <button
            key={i}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={i === at}
            tabIndex={i === at ? 0 : -1}
            onClick={() => setAt(i)}
            onKeyDown={(e) => {
              const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
              if (!step) return;
              const n = (i + step + items.length) % items.length;
              setAt(n);
              tabs.current[n]?.focus();
            }}
          >
            <span>{it.time}</span>
            {it.label}
          </button>
        ))}
      </div>
      <div className="scene" role="tabpanel" aria-live="polite">
        <div className="scene-photo">
          {d.url && <Image key={d.url} src={d.url} alt={d.title} fill sizes="(min-width: 860px) 55vw, 100vw" className="object-cover" />}
        </div>
        <div className="scene-text">
          <span className="clock">{d.time}</span>
          <h3>{d.title}</h3>
          <p>{d.text}</p>
          {msg && items.length > 1 && (
            <div className="phone-msg" key={at}>
              <span className="dot" aria-hidden>
                {shortName.charAt(0)}
              </span>
              <div>
                <b>Tolu {msg}</b>
                <small>Example message to parents, {d.time}</small>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ---------- Houses: tap Cheer ----------

export function HouseBoard({
  houses,
}: {
  houses: { name: string; value: string; fill: string; text: string; points: number | null }[];
}) {
  // Cheers are just for fun on this visit; they're added to the school's own points.
  const [cheers, setCheers] = useState(() => houses.map(() => 0));
  const scores = houses.map((h, i) => (h.points ?? 0) + cheers[i]);
  const max = Math.max(1, ...scores);
  const showPoints = houses.some((h) => h.points !== null);

  return (
    <div className="board" style={{ ["--n" as string]: houses.length }}>
      {houses.map((h, i) => (
        <div className="house" key={h.name}>
          <div className="meter">
            <div className="fill" style={{ background: h.fill, height: `${Math.max(12, (scores[i] / max) * 100)}%` }} />
          </div>
          <h3>{h.name}</h3>
          {h.value && <span className="value">{h.value}</span>}
          <span className="pts" aria-live="polite">
            {showPoints ? `${scores[i]} points` : cheers[i] ? `${cheers[i]} cheers` : " "}
          </span>
          <button
            type="button"
            className="btn"
            onClick={() => setCheers((c) => c.map((v, j) => (j === i ? v + 1 : v)))}
          >
            Cheer<span className="sr"> for {h.name}</span>
          </button>
        </div>
      ))}
    </div>
  );
}

// ---------- Life at ...: tabs on wide screens, swipe on phones ----------

export function LifeTabs({
  items,
}: {
  items: { tab: string; title: string; text: string; facts: string[]; url: string | null; fill: string; ink: string }[];
}) {
  const panels = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const go = (i: number) => panels.current?.scrollTo({ left: panels.current.clientWidth * i });

  return (
    <>
      <div className="tabs" role="tablist" aria-label="Life at the school">
        {items.map((it, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={i === at}
            onClick={() => go(i)}
            style={i === at ? { background: it.fill, color: it.ink } : undefined}
          >
            {it.tab}
          </button>
        ))}
      </div>
      <div
        className="panels"
        ref={panels}
        // Keyboard users can focus the strip and swipe it with the arrow keys.
        tabIndex={0}
        role="region"
        aria-label="Life at the school, swipe for more"
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      >
        {items.map((it, i) => (
          <article className="panel" key={i} style={{ ["--accent" as string]: it.fill }} aria-label={it.tab}>
            <figure>
              <div className="photo">
                {it.url && <Image src={it.url} alt="" fill sizes="(min-width: 860px) 40vw, 90vw" className="object-cover" />}
              </div>
              <figcaption>{it.tab.toLowerCase()}</figcaption>
            </figure>
            <div>
              <h3>{it.title}</h3>
              <p>{it.text}</p>
              {it.facts.length > 0 && (
                <ul>
                  {it.facts.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              )}
            </div>
          </article>
        ))}
      </div>
      <div className="dots" aria-hidden>
        {items.map((_, i) => (
          <span key={i} className={i === at ? "on" : ""} />
        ))}
      </div>
    </>
  );
}

// ---------- Gallery mosaic, with a tap-to-enlarge viewer ----------

export function Mosaic({ photos }: { photos: { url: string; caption: string }[] }) {
  const viewer = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(0);
  const open = (i: number) => {
    setAt((i + photos.length) % photos.length);
    if (!viewer.current?.open) viewer.current?.showModal();
  };
  const sizes = ["big", "tall"];

  return (
    <>
      <div className="mosaic">
        {photos.map((p, i) => (
          <button key={p.url} type="button" className={sizes[i] ?? ""} onClick={() => open(i)} aria-label={`Open photo: ${p.caption}`}>
            <Image src={p.url} alt="" fill sizes={i === 0 ? "(min-width: 760px) 50vw, 100vw" : "(min-width: 760px) 25vw, 50vw"} className="object-cover" />
          </button>
        ))}
      </div>
      <dialog
        ref={viewer}
        className="ws-viewer"
        aria-label="Photo viewer"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") open(at + 1);
          if (e.key === "ArrowLeft") open(at - 1);
        }}
        onClick={(e) => {
          if (e.target === viewer.current) viewer.current?.close();
        }}
      >
        {photos[at] && (
          <>
            <div className="big-photo">
              <Image src={photos[at].url} alt={photos[at].caption} fill sizes="90vw" className="object-contain" />
            </div>
            <p>{photos[at].caption}</p>
          </>
        )}
        <div className="viewer-bar">
          <button type="button" className="btn" onClick={() => open(at - 1)}>
            ‹ Back
          </button>
          <button type="button" className="btn" onClick={() => viewer.current?.close()}>
            Close
          </button>
          <button type="button" className="btn" onClick={() => open(at + 1)}>
            Next ›
          </button>
        </div>
      </dialog>
    </>
  );
}

// ---------- Parents' words ----------

export function Quotes({ quotes }: { quotes: { text: string; who: string }[] }) {
  const [at, setAt] = useState(0);
  const q = quotes[at];
  return (
    <div className="voice-card">
      <blockquote aria-live="polite">{q.text}</blockquote>
      <cite>{q.who}</cite>
      {quotes.length > 1 && (
        <div className="voice-row">
          <button type="button" className="btn" aria-label="Previous quote" onClick={() => setAt((at - 1 + quotes.length) % quotes.length)}>
            ‹
          </button>
          <button type="button" className="btn" aria-label="Next quote" onClick={() => setAt((at + 1) % quotes.length)}>
            ›
          </button>
        </div>
      )}
    </div>
  );
}
