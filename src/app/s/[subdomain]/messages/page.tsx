import Link from "next/link";
import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { EmptyState, Pill } from "@/components/app";
import { Tabs, Toast } from "@/components/app-client";
import { ChatIcon, EditIcon, SearchIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, inputClass, pressClass } from "@/components/ui";
import { timeOf } from "@/lib/gate";
import { formatPhone } from "@/lib/login-id";
import { heroButtonClass, SchoolShell } from "../school-shell";
import { requireRecordsManager } from "../students/records";
import { sendWaitingNow } from "./actions";
import { BudgetNote, CHANNEL_LABEL, KIND_LABEL, REASON, STATUS, type Budget, type MessageRow } from "./parts";

// Parent messages (Stage 7, PRD 6.6), in practice mode: the log with search (FR-6.8), and
// "practice phones" showing exactly what each parent would receive. Nothing is really sent.
export default function MessagesPage(props: PageProps<"/s/[subdomain]/messages">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading messages">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-5xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-24 w-full rounded-[24px]" />
            <Bone className="mt-5 h-96 w-full rounded-[24px]" />
          </div>
        </Loading>
      }
    >
      <Messages params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const FILTERS = [
  { value: "", label: "All" },
  { value: "delivered", label: "Delivered" },
  { value: "queued", label: "Waiting" },
  { value: "failed", label: "Failed" },
  { value: "not_sent", label: "Not sent" },
];
const SAVED: Record<string, string> = {
  sent: "Waiting messages sent.",
  off: "Sending is switched off on this server.",
};

async function Messages({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  const q = typeof query.q === "string" ? query.q.slice(0, 60) : "";
  const status = typeof query.status === "string" && FILTERS.some((f) => f.value === query.status) ? query.status : "";
  const [{ data }, { data: budgetRows }] = await Promise.all([
    supabase.rpc("messages_find", { p_query: q || null, p_status: status || null, p_limit: 50 }),
    supabase.rpc("message_budget_status"),
  ]);
  const rows = (data as MessageRow[] | null) ?? [];
  const budget = (budgetRows as Budget[] | null)?.[0];
  const keep = (s: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (s) p.set("status", s);
    const str = p.toString();
    return `/messages${str ? `?${str}` : ""}`;
  };

  // Practice phones: each parent's number with their messages, oldest first, like a phone.
  const phones = new Map<string, { name: string; messages: MessageRow[] }>();
  for (const m of rows) {
    if (m.status === "not_sent") continue;
    const p = phones.get(m.to_phone) ?? { name: m.guardian_name ?? formatPhone(m.to_phone), messages: [] };
    p.messages.unshift(m);
    phones.set(m.to_phone, p);
  }

  const log =
    rows.length === 0 ? (
      <div className={cardClass}>
        <EmptyState title={q || status ? "No messages match" : "No messages yet"} icon={<ChatIcon />}>
          {q || status ? "Try another name or phone number." : "Messages appear here when students are scanned at the gate."}
        </EmptyState>
      </div>
    ) : (
      <ul className={`${cardClass} divide-y divide-line p-1.5`}>
        {rows.map((m) => (
          <li key={m.id} className="px-3 py-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-bold">{m.student_name ?? "Student"}</span>
              <span className="text-caption text-ink-muted">· {KIND_LABEL[m.kind] ?? m.kind}</span>
              <span className="ml-auto">
                <Pill tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Pill>
              </span>
            </div>
            <p className="mt-1 text-caption text-ink-muted">
              To {m.guardian_name ?? "parent"} ({formatPhone(m.to_phone)}) · {CHANNEL_LABEL[m.channel] ?? m.channel}
              {m.fallback_of ? ` instead of ${m.fallback_channel === "push" ? "push" : "WhatsApp"}` : ""} · {timeOf(m.created_at)}
              {m.attempts > 1 ? ` · ${m.attempts} tries` : ""}
            </p>
            <p className="mt-2 rounded-[14px] bg-surface-sunk px-3 py-2 text-body">{m.body}</p>
            {m.status === "not_sent" && m.not_sent_reason && (
              <p className="mt-1.5 text-caption font-bold text-ink">Not sent: {REASON[m.not_sent_reason] ?? m.not_sent_reason}.</p>
            )}
            {m.error && m.status !== "delivered" && m.status !== "sent" && (
              <p className="mt-1.5 text-caption font-bold text-danger-ink">{m.error}</p>
            )}
          </li>
        ))}
      </ul>
    );

  const practice =
    phones.size === 0 ? (
      <div className={cardClass}>
        <EmptyState title="No practice messages yet" icon={<ChatIcon />}>
          Check a student in at the gate. Their parents&apos; pretend phones appear here.
        </EmptyState>
      </div>
    ) : (
      <div className="grid gap-4 md:grid-cols-2">
        {[...phones.entries()].map(([phone, p]) => (
          <section key={phone} aria-label={`Practice phone of ${p.name}`} className="overflow-hidden rounded-[28px] bg-ink p-2 shadow-panel">
            <div className="rounded-[22px] bg-[#e9efe9]">
              <div className="flex items-center gap-3 rounded-t-[22px] bg-[#0b5c43] px-4 py-3 text-white">
                <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full bg-white/20 font-bold">
                  {p.name.slice(0, 1)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-bold">{p.name}</span>
                  <span className="block text-caption text-white/85">{formatPhone(phone)}</span>
                </span>
              </div>
              <ol className="space-y-2 p-3">
                {p.messages.slice(-12).map((m) => (
                  <li key={m.id} className="max-w-[85%] rounded-[16px] rounded-tl-[4px] bg-white px-3 py-2 shadow-sm">
                    <p className="text-body [overflow-wrap:anywhere]">{m.body}</p>
                    <p className="mt-1 text-right text-caption text-ink-muted">
                      {CHANNEL_LABEL[m.channel] ?? m.channel} · {timeOf(m.created_at)} · {STATUS[m.status].label}
                    </p>
                  </li>
                ))}
              </ol>
              <p className="rounded-b-[22px] bg-warning-tint px-4 py-2 text-center text-caption font-bold text-warning-ink">
                Practice: not really sent
              </p>
            </div>
          </section>
        ))}
      </div>
    );

  return (
    <SchoolShell
      school={school}
      me={me}
      current="messages"
      wide
      title="Messages"
      subtitle="What parents are told when their child arrives, leaves or is absent."
      actions={
        <Link href="/settings/messages" className={heroButtonClass}>
          <EditIcon className="h-5 w-5" />
          Wording
        </Link>
      }
    >
      {typeof query.saved === "string" && SAVED[query.saved] && <Toast message={SAVED[query.saved]} />}
      <p role="note" className="mb-4 rounded-[20px] bg-warning-tint px-5 py-4 text-body text-warning-ink shadow-panel">
        <b>Practice mode.</b> Messages go to the pretend phones on this page. No real parent is contacted until the owner
        approves real sending in writing.
      </p>
      {budget && <BudgetNote budget={budget} />}

      <form action="/messages" className={`${cardClass} mb-4 space-y-3`} role="search">
        <label className="block">
          <span className="font-bold">Find messages</span>
          <span className="relative mt-1.5 block">
            <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted" />
            <input type="search" name="q" defaultValue={q} placeholder="Student, parent or phone" className={`${inputClass} mt-0 pl-12`} />
          </span>
        </label>
        {status && <input type="hidden" name="status" value={status} />}
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => (
            <Link
              key={f.value}
              href={keep(f.value)}
              aria-current={status === f.value ? "true" : undefined}
              className={`inline-flex min-h-12 items-center whitespace-nowrap rounded-full border-2 px-4 font-bold ${pressClass} ${
                status === f.value ? "border-brand bg-brand text-on-brand" : "border-line-strong bg-surface text-ink"
              }`}
            >
              {f.label}
            </Link>
          ))}
          <span className="ml-auto">
            <ActionButton action={sendWaitingNow} label="Send waiting messages" pendingLabel="Sending…" className={`inline-flex min-h-12 items-center rounded-[14px] bg-surface-sunk px-4 font-bold ${pressClass}`} />
          </span>
        </div>
      </form>

      <Tabs
        label="Messages"
        initial={typeof query.tab === "string" ? query.tab : undefined}
        tabs={[
          { key: "log", label: rows.length === 50 ? "Latest 50" : `Log (${rows.length})`, content: log },
          { key: "phones", label: `Practice phones (${phones.size})`, content: practice },
        ]}
      />
    </SchoolShell>
  );
}
