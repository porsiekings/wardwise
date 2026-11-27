import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Count, EmptyState, Row, RowList, SectionTitle } from "@/components/app";
import { ChatIcon, PlusIcon, ShieldIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, primaryButtonClass } from "@/components/ui";
import { whenLabel } from "@/lib/chats";
import { isPeopleManager, roleLabel, type Role } from "@/lib/roles";
import { initials } from "@/lib/students";
import { requireMember, schoolOrNotFound } from "../member";
import { heroButtonClass, SchoolShell } from "../school-shell";

// Chats (step 7): a parent's conversations with their child's teachers and the office, and a
// teacher's with their pupils' families. The proprietor and admins also see every conversation
// (who and when, not the words) under All conversations.
export default function ChatsPage(props: PageProps<"/s/[subdomain]/chats">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading your chats">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-72 w-full rounded-[28px]" />
          </div>
        </Loading>
      }
    >
      <Chats params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

type Mine = { id: string; other_name: string; other_detail: string; last_body: string | null; last_mine: boolean | null; last_at: string; unread: number };
type All = { id: string; guardian_name: string; staff_name: string; staff_role: Role; messages: number; last_at: string };

function Avatar({ name }: { name: string }) {
  return (
    <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-tint font-display text-[16px] font-extrabold text-brand">
      {initials(name)}
    </span>
  );
}

async function Chats({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (me.role === "student" || me.role === "gate_officer") redirect("/home");
  const manager = isPeopleManager(me.role);
  const showAll = manager && query.view === "all";

  const tabs = manager && (
    <nav aria-label="Which chats" className="mb-4 grid grid-cols-2 gap-1 rounded-[16px] bg-surface p-1 shadow-panel">
      {[
        { href: "/chats", label: "My chats", on: !showAll },
        { href: "/chats?view=all", label: "All conversations", on: showAll },
      ].map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.on ? "page" : undefined}
          className={`grid min-h-12 place-items-center rounded-[12px] px-2 text-center font-bold ${t.on ? "bg-brand text-on-brand" : "text-ink-muted hover:bg-surface-sunk hover:text-ink"}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );

  const newChat = (
    <Link href="/chats/new" className={heroButtonClass}>
      <PlusIcon className="h-5 w-5" />
      New chat
    </Link>
  );

  if (showAll) {
    const { data } = await supabase.rpc("chat_oversight_list");
    const all = (data as All[] | null) ?? [];
    return (
      <SchoolShell school={school} me={me} current="chats" title="Chats" subtitle="Every conversation between families and staff" actions={newChat}>
        {tabs}
        <p className={`${cardClass} flex items-start gap-3 text-body`}>
          <ShieldIcon className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
          <span>Only who and when shows here. Opening a conversation shows the words, and is recorded in the audit log.</span>
        </p>
        <SectionTitle>{all.length ? `${all.length} ${all.length === 1 ? "conversation" : "conversations"}` : "Conversations"}</SectionTitle>
        {all.length === 0 ? (
          <div className={cardClass}>
            <EmptyState title="No conversations yet" icon={<ChatIcon />}>
              When families and staff write to each other, their conversations are listed here.
            </EmptyState>
          </div>
        ) : (
          <RowList>
            {all.map((c) => (
              <Row
                key={c.id}
                href={`/chats/${c.id}?as=school`}
                lead={<Avatar name={c.guardian_name} />}
                title={`${c.guardian_name} and ${c.staff_name}`}
                detail={`${roleLabel[c.staff_role]} · ${c.messages} ${c.messages === 1 ? "message" : "messages"} · ${whenLabel(c.last_at)}`}
              />
            ))}
          </RowList>
        )}
      </SchoolShell>
    );
  }

  const { data } = await supabase.rpc("chat_list");
  const chats = ((data as Mine[] | null) ?? []).filter((c) => c.last_body !== null);
  const unread = chats.reduce((n, c) => n + c.unread, 0);
  const parent = me.role === "parent";

  return (
    <SchoolShell
      school={school}
      me={me}
      current="chats"
      title="Chats"
      subtitle={unread ? `${unread} new ${unread === 1 ? "message" : "messages"}` : parent ? "Write to your child's teachers and the school" : "Write to your pupils' families"}
      actions={newChat}
    >
      {tabs}
      {chats.length === 0 ? (
        <div className={cardClass}>
          <EmptyState
            title="No chats yet"
            icon={<ChatIcon />}
            action={
              <Link href="/chats/new" className={primaryButtonClass}>
                Start a chat
              </Link>
            }
          >
            {parent
              ? "Write to your child's class teacher, their subject teachers or the school office."
              : "Write to the parents of children you teach. They can write to you too."}
          </EmptyState>
        </div>
      ) : (
        <RowList>
          {chats.map((c) => (
            <Row
              key={c.id}
              href={`/chats/${c.id}`}
              lead={<Avatar name={c.other_name} />}
              title={
                <span className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{c.other_name}</span>
                  <span className="shrink-0 text-caption font-normal text-ink-muted">{whenLabel(c.last_at)}</span>
                </span>
              }
              detail={
                <span className={`line-clamp-2 ${c.unread ? "font-bold text-ink" : ""}`}>
                  {c.last_mine ? "You: " : ""}
                  {c.last_body}
                </span>
              }
              trail={c.unread ? <Count n={c.unread} tone="brand" /> : undefined}
              chevron={false}
            />
          ))}
        </RowList>
      )}
      <p className="mt-4 px-1 text-caption text-ink-muted">The school can read chats to keep children safe.</p>
    </SchoolShell>
  );
}
