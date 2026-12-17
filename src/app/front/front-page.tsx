import Image from "next/image";
import { unbounded } from "@/lib/brand-fonts";
import { AREAS, KEPT_SAFE, MADE_FOR, ROLES, SCHOOL_DAY, STATUS_LABEL, type Status } from "./content";
import { HeroTilt } from "./hero-tilt";
import { Bubble, Dashboard, GateScreen, IdCard, Phone, QrSymbol, ReportCard } from "./scene-pieces";
import "./front.css";
// Photographs from Pexels (free licence): see photos/CREDITS.md.
import arrival from "./photos/arrival.jpg";
import classmates from "./photos/classmates.jpg";
import classroom from "./photos/classroom.jpg";
import lesson from "./photos/lesson.jpg";
import motherDaughter from "./photos/mother-daughter.jpg";
import proprietor from "./photos/proprietor.jpg";
import teacher from "./photos/teacher.jpg";

// Wardwise's own front page (Stage 10b). The product is shown as objects in space rather than
// described: the opening scene, the gate story, the school day as a sequence. Server-rendered
// with no browser code at all: depth, hover and scroll effects are CSS, so it stays fast on a slow phone.

function StatusTag({ status, className = "" }: { status: Status; className?: string }) {
  return <span className={`chip chip-${status} ${className}`}>{STATUS_LABEL[status]}</span>;
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6" fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.1.7a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}

function Actions({ whatsapp, demoUrl, tone }: { whatsapp?: string; demoUrl: string; tone: "dark" | "light" }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
      {whatsapp && (
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="front-button front-button-yellow">
          <WhatsAppIcon />
          Chat with us on WhatsApp
        </a>
      )}
      <a href={demoUrl} className={`front-button front-button-${tone === "dark" ? "ghost" : "outline"}`}>
        See a demo school
      </a>
    </div>
  );
}

export function FrontPage({ whatsapp, demoUrl }: { whatsapp?: string; demoUrl: string }) {
  const ready = SCHOOL_DAY.filter((d) => d.status === "now").length;
  return (
    <div className={`front ${unbounded.variable} relative flex flex-1 flex-col`}>
      <QrSymbol />
      <a
        href="#main"
        className="sr-only z-50 bg-white font-bold text-[#16181c] focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:px-4 focus:py-3"
      >
        Skip to the page content
      </a>

      {/* 1. The opening: Wardwise as objects floating in a dark room */}
      <header id="top" className="hero front-dark relative overflow-hidden">
        <HeroTilt />
        <div className="hero-photo" aria-hidden="true">
          <Image src={classroom} alt="" fill loading="eager" sizes="100vw" className="object-cover" />
        </div>
        <div className="hero-light" aria-hidden="true" />
        <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 lg:px-10">
          <nav aria-label="Wardwise" className="topbar">
            <a href="#top" className="front-display flex min-h-12 items-center gap-2 text-[20px] text-[#f6f1e7]">
              <span className="brand-dot" aria-hidden="true" />
              Wardwise
            </a>
            <ul className="topbar-links">
              <li className="topbar-more"><a href="#how">How it works</a></li>
              <li className="topbar-more"><a href="#runs">What it does</a></li>
              <li className="topbar-more"><a href="#safe">Safety</a></li>
              <li>
                <a href={demoUrl} aria-label="See a demo school" className="topbar-demo">
                  <span className="max-sm:hidden">See a demo school</span>
                  <span className="sm:hidden">Demo school</span>
                </a>
              </li>
            </ul>
          </nav>
          <div className="mx-auto mt-12 max-w-[60rem] text-center sm:mt-16">
            <p className="hero-kicker">School management for Nigerian secondary schools</p>
            <h1 className="hero-title front-display">From the school gate to the report card.</h1>
            <p className="mx-auto mt-6 max-w-[38rem] text-[19px] leading-[1.5] text-[#d9d4cb]">
              Gate check-in with QR ID cards, an instant message to every parent, attendance, results and
              parent chats. One system for the whole school day, JSS 1 to SS 3.
            </p>
            <div className="mt-8">
              <Actions whatsapp={whatsapp} demoUrl={demoUrl} tone="dark" />
            </div>
          </div>
        </div>

        <figure
          aria-label="A classroom of Nigerian secondary school students. In front of it float the parts of Wardwise: a student's ID card being scanned, her parent's WhatsApp message, the school's live dashboard and a report card."
          className="stage"
        >
          <div className="scene" aria-hidden="true">
            <div className="floor" />
            <div className="piece p-dash"><div className="bob bob-a"><Dashboard /></div></div>
            <div className="piece p-report"><div className="bob bob-b"><ReportCard /></div></div>
            <div className="piece p-card"><div className="bob bob-c"><IdCard scan /></div></div>
            <div className="piece p-phone">
              <div className="bob bob-b">
                <Phone>
                  <Bubble text="Good morning. Amaka Obi arrived at school at 7:31 am." time="7:31" />
                  <Bubble text="Amaka Obi left school at 4:02 pm." time="16:02" />
                </Phone>
              </div>
            </div>
            <div className="piece p-chip1"><div className="bob bob-a"><span className="chip chip-glass"><span className="live-dot" />Checked in, 7:31</span></div></div>
            <div className="piece p-chip2"><div className="bob bob-c"><span className="chip chip-glass chip-glass-late">Late, 7:46</span></div></div>
          </div>
        </figure>
      </header>

      <main id="main" className="flex-1">
        {/* 2. The gate story: one scan, followed as you scroll */}
        <section id="how" aria-labelledby="story-title" className="front-ivory scroll-mt-4">
          <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 lg:px-10 lg:py-32">
            <h2 id="story-title" data-reveal className="section-title front-display max-w-[14ch]">
              One scan. Every parent knows.
            </h2>
            <div className="story mt-12 grid grid-cols-[minmax(0,1fr)] gap-10 lg:mt-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-16">
              <div className="story-sticky">
                <figure
                  aria-label="The gate scanner shows Amaka Obi checked in at 7:31 am. At home, a mother and her daughter read the WhatsApp message on her phone."
                  className="story-stage"
                >
                  <div className="story-scene" aria-hidden="true">
                    <div className="story-photo">
                      <Image src={motherDaughter} alt="" fill sizes="(min-width: 1024px) 380px, 60vw" className="object-cover object-[60%_50%]" />
                    </div>
                    <div className="story-card"><IdCard initials="AO" /></div>
                    <div className="story-tablet"><GateScreen /></div>
                    <div className="story-phone">
                      <Phone>
                        <Bubble text="Good morning. Amaka Obi arrived at school at 7:31 am." time="7:31" />
                      </Phone>
                    </div>
                  </div>
                </figure>
              </div>
              <ol className="story-steps">
                {[
                  { time: "7:31:02", title: "The card is scanned", detail: "At the gate, with a phone camera or a handheld scanner." },
                  { time: "7:31:03", title: "Marked in, on time", detail: "After the late time, it's marked late by itself." },
                  { time: "7:31:05", title: "Mum gets a WhatsApp", detail: "Or an SMS, if WhatsApp can't get through." },
                ].map((s, i) => (
                  <li key={s.title} className={`story-step story-step-${i + 1}`}>
                    <p className="front-display text-[15px] text-[#1e7a4e]">{s.time}</p>
                    <h3 className="front-display mt-3 text-[26px] leading-[1.15] sm:text-[32px]">{s.title}</h3>
                    <p className="mt-3 max-w-[24rem] text-[18px] leading-[1.5] text-[#5d6470]">{s.detail}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* 3. A school day, as a sequence you swipe through */}
        <section aria-labelledby="day-title" className="front-dark relative overflow-hidden">
          <figure className="day-photo">
            <div className="day-photo-img">
              <Image src={lesson} alt="Students in white uniforms at their desks during a lesson, smiling towards the front of the class." fill sizes="100vw" className="object-cover object-[50%_40%]" />
            </div>
            <div className="day-photo-chip" aria-hidden="true">
              <span className="chip chip-glass"><span className="live-dot" />JSS 2A: 31 of 32 in</span>
            </div>
          </figure>
          <div className="day-glow" aria-hidden="true" />
          <div className="relative mx-auto -mt-28 w-full max-w-6xl px-4 sm:-mt-36 sm:px-6 lg:px-10">
            <div data-reveal className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <h2 id="day-title" className="section-title front-display max-w-[13ch] text-[#f6f1e7]">
                A school day with Wardwise
              </h2>
              <p className="max-w-[22rem] text-[18px] leading-[1.5] text-[#d9d4cb]">
                {ready} of these {SCHOOL_DAY.length} work today. The rest are on the way.
              </p>
            </div>
          </div>
          <div className="relative pb-20 pt-12 lg:pb-32">
            <ol tabIndex={0} aria-label="The school day, from 7:30 to the end of term. Scroll sideways for more." className="day-track">
              {SCHOOL_DAY.map((d, i) => (
                <li key={d.title} className={`day-tile day-tile-${d.status}`} style={{ ["--i" as string]: i }}>
                  <p className="day-time front-display">{d.time}</p>
                  <h3 className="mt-auto text-[20px] font-bold leading-snug text-white">{d.title}</h3>
                  <p className="mt-2 text-[16px] leading-[1.45] text-[#d9d4cb]">{d.detail}</p>
                  <StatusTag status={d.status} className="mt-5 self-start" />
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 4. Everything a school runs, as one big typographic list */}
        <section id="runs" aria-labelledby="areas-title" className="front-paper scroll-mt-4">
          <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:px-10 lg:py-32">
            <div>
              <h2 id="areas-title" data-reveal className="section-title section-title-sm front-display max-w-[12ch]">
                Everything your school runs, in one place
              </h2>
              {/* The people behind it: a teacher at the desks, the proprietor at hers. */}
              <div className="people" data-reveal>
                <figure className="people-teacher">
                  <Image src={teacher} alt="A teacher leans over a desk to guide two students through their exercise books." fill sizes="(min-width: 1024px) 300px, 62vw" className="object-cover" />
                </figure>
                <div className="people-report" aria-hidden="true"><ReportCard /></div>
                <figure className="people-proprietor">
                  <Image src={proprietor} alt="A proprietor at her desk, working on a laptop." fill sizes="(min-width: 1024px) 220px, 44vw" className="object-cover object-[50%_35%]" />
                </figure>
                <div className="people-chip" aria-hidden="true">
                  <span className="chip chip-glass"><span className="live-dot" />412 in, 9 late</span>
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-14">
              {(["now", "soon"] as const).map((status) => (
                <div key={status} data-reveal>
                  <h3 className={`chip chip-${status} chip-lg`}>{STATUS_LABEL[status]}</h3>
                  <ul className="mt-4">
                    {AREAS.filter((a) => a.status === status).map((a) => (
                      <li key={a.title} className={`area area-${status}`}>
                        <h4 className="front-display area-name">{a.title}</h4>
                        <p className="area-detail">{a.items}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Everyone has their own Wardwise: one badge per role, hanging at the gate */}
        <section aria-labelledby="roles-title" className="front-dark roles-room relative overflow-hidden">
          <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-20 sm:px-6 lg:px-10 lg:pt-32">
            <h2 id="roles-title" data-reveal className="section-title front-display max-w-[16ch] text-[#f6f1e7]">
              Everyone in the school has their own Wardwise
            </h2>
            <p data-reveal className="mt-6 max-w-[34rem] text-[18px] leading-[1.5] text-[#d9d4cb]">
              Each person signs in and sees only what their role needs.
            </p>
            <ul className="badges mt-12">
              {ROLES.map((r, i) => (
                <li key={r.who} className={`badge badge-${i + 1}`}>
                  <span className="badge-clip" aria-hidden="true" />
                  <div className="badge-top" aria-hidden="true">
                    <span className="brand-dot" />
                    <span className="front-display text-[13px]">Wardwise</span>
                  </div>
                  <div className="badge-body">
                    <span className="badge-face front-display" aria-hidden="true">{r.initials}</span>
                    <h3 className="mt-4 text-[21px] font-bold leading-snug">{r.who}</h3>
                    <p className="mt-3 text-[16px] leading-[1.45] text-[#44474e]">{r.what}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 6. Kept safe: each school sealed in its own layer */}
        <section id="safe" aria-labelledby="safe-title" className="front-dark relative overflow-hidden scroll-mt-4">
          <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-14 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:px-10 lg:py-32">
            <figure aria-label="Each school's records sit in their own sealed layer, apart from every other school. On the top layer, students arrive at school smiling." className="vault" data-reveal>
              <div className="vault-scene" aria-hidden="true">
                <div className="pane pane-3"><span className="front-display">Another school</span></div>
                <div className="pane pane-2"><span className="front-display">Another school</span></div>
                <div className="pane pane-1">
                  <Image src={arrival} alt="" fill sizes="(min-width: 1024px) 300px, 250px" className="pane-photo object-cover object-[30%_40%]" />
                  <span className="front-display relative">Your school</span>
                  <span className="vault-lock">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-7 w-7">
                      <rect x="5" y="11" width="14" height="10" rx="2" />
                      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                    </svg>
                  </span>
                </div>
              </div>
            </figure>
            <div data-reveal>
              <h2 id="safe-title" className="section-title front-display max-w-[12ch] text-[#f6f1e7]">
                Children&apos;s data, kept safe
              </h2>
              <ul className="mt-10">
                {KEPT_SAFE.map((k) => (
                  <li key={k} className="flex gap-4 border-t border-white/10 py-5 text-[18px] leading-[1.45] text-[#ece7dd]">
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-[#3ccf7e]" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <path d="m5 12.5 4.5 4.5L19 7.5" />
                    </svg>
                    {k}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 7. Made for Nigerian schools, then the ask */}
        <section aria-labelledby="ask-title" className="front-ivory relative overflow-hidden">
          <div className="mx-auto w-full max-w-6xl px-4 pt-20 sm:px-6 lg:px-10 lg:pt-28">
            <h2 data-reveal className="section-title section-title-sm front-display">Made for Nigerian schools</h2>
            <dl data-reveal className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {MADE_FOR.map((m) => (
                <div key={m.title} className="made-tile">
                  <dt className="front-display text-[18px] leading-snug">{m.title}</dt>
                  <dd className="mt-2 text-[16px] leading-[1.5] text-[#5d6470]">{m.detail}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:px-10 lg:py-32">
            <div data-reveal className="text-center lg:text-left">
              <h2 id="ask-title" className="ask-title front-display">Want Wardwise in your school?</h2>
              <p className="mx-auto mt-6 max-w-[28rem] text-[19px] leading-[1.5] text-[#5d6470] lg:mx-0">
                Send us a message. We&apos;ll show you the demo school.
              </p>
              <div className="mt-8 [&>div]:lg:justify-start">
                <Actions whatsapp={whatsapp} demoUrl={demoUrl} tone="light" />
              </div>
            </div>
            <figure aria-label="Classmates in uniform laughing together, with their student ID cards in front." className="fan" data-reveal>
              <div className="fan-photo" aria-hidden="true">
                <Image src={classmates} alt="" fill sizes="(min-width: 1024px) 460px, 92vw" className="object-cover object-[55%_40%]" />
              </div>
              <div className="fan-scene" aria-hidden="true">
                <div className="fan-card fan-1"><IdCard name="Tobi Adeyemi" cls="JSS 3B" initials="TA" /></div>
                <div className="fan-card fan-2"><IdCard name="Halima Bello" cls="JSS 1A" initials="HB" /></div>
                <div className="fan-card fan-3"><IdCard /></div>
              </div>
            </figure>
          </div>
        </section>
      </main>

      <footer className="front-dark px-4 py-10 text-[14px] text-[#b8b2a7] sm:px-6 lg:px-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="brand-dot" aria-hidden="true" />
            <span className="front-display text-[#f6f1e7]">Wardwise</span>
            <span>School management for Nigerian secondary schools.</span>
          </p>
          <p>The demo school uses made-up names and practice messages only.</p>
        </div>
      </footer>
    </div>
  );
}
