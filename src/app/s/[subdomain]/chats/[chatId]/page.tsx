import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LiveRefresh } from "@/components/app-client";
import { ShieldIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { groupByDay, timeLabel, type ChatLine } from "@/lib/chats";
import { isPeopleManager } from "@/lib/roles";
import { requireMember, schoolOrNotFound } from "../../member";
import { SchoolShell } from "../../school-shell";
import { Composer, ScrollToEnd } from "../chat-parts";

// One chat (step 7). The two sides read and write here; it refreshes every 15 seconds while open.
// With ?as=school, the proprietor or an admin reads someone else's chat: read-only, and logged.
export default function ChatPage(props: PageProps<"/s/[subdomain]/chats/[chatId]">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the chat">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl space-y-3 px-4 sm:px-6 lg:px-10">
            <Bone className="h-16 w-3/4 rounded-[22px]" />
            <Bone className="ml-auto h-16 w-2/3 rounded-[22px]" />
          </div>
        </Loading>
      }
    >
      <Chat params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

type Mine = { id: string; other_name: string; other_detail: string };
type SchoolRow = { id: string; sender_id: string; sender_name: string; body: string; created_at: string };

async function Chat({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string; chatId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain, chatId }, query] = await Promise.all([params, searchParams]);
  // A chat that isn't mine (or doesn't exist) goes back to my chats, never "School not found".
  if (!/^[0-9a-f-]{36}$/.test(chatId)) redirect("/chats");
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (me.role === "student" || me.role === "gate_officer") redirect("/home");

  const { data: listData } = await supabase.rpc("chat_list");
  const mine = ((listData as Mine[] | null) ?? []).find((c) => c.id === chatId);

  // The school's view of someone else's chat: read-only, and recorded in the audit log.
  if (!mine) {
    if (!isPeopleManager(me.role) || query.as !== "school") redirect("/chats");
    const { data, error } = await supabase.rpc("chat_open_as_school", { p_chat: chatId });
    if (error) redirect("/chats?view=all");
    const rows = (data as SchoolRow[] | null) ?? [];
    const { data: all } = await supabase.rpc("chat_oversight_list");
    const about = ((all as { id: string; guardian_name: string; staff_name: string }[] | null) ?? []).find((c) => c.id === chatId);
    const lines: ChatLine[] = rows.map((r) => ({ id: r.id, mine: false, body: r.body, created_at: r.created_at, sender: r.sender_name }));
    return (
      <SchoolShell
        school={school}
        me={me}
        current="chats"
        title={about ? `${about.guardian_name} and ${about.staff_name}` : "Conversation"}
        back={{ href: "/chats?view=all", label: "Back to all conversations" }}
      >
        <p className={`${cardClass} flex items-start gap-3 text-body`}>
          <ShieldIcon className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
          <span>You&apos;re reading as the school, to keep children safe. This is recorded in the audit log. You can&apos;t write here.</span>
        </p>
        <Thread lines={lines} showNames />
      </SchoolShell>
    );
  }

  const [{ data: messageRows }] = await Promise.all([
    supabase.from("chat_message").select("id, sender_id, body, created_at").eq("chat_id", chatId).order("created_at"),
    supabase.rpc("chat_mark_read", { p_chat: chatId }),
  ]);
  const lines: ChatLine[] = ((messageRows as { id: string; sender_id: string; body: string; created_at: string }[] | null) ?? []).map((m) => ({
    id: m.id,
    mine: m.sender_id === me.user_id,
    body: m.body,
    created_at: m.created_at,
  }));

  return (
    <SchoolShell
      school={school}
      me={me}
      current="chats"
      title={mine.other_name}
      subtitle={
        <span className="flex flex-wrap items-center gap-x-3">
          {mine.other_detail}
          <LiveRefresh seconds={15} />
        </span>
      }
      back={{ href: "/chats", label: "Back to chats" }}
    >
      <Thread lines={lines} />
      <section aria-label="Write a message" className={`${cardClass} mt-4`}>
        <Composer chatId={chatId} />
        <p className="mt-2 text-caption text-ink-muted">The school can read chats to keep children safe.</p>
      </section>
      <ScrollToEnd count={lines.length} />
    </SchoolShell>
  );
}

function Thread({ lines, showNames = false }: { lines: ChatLine[]; showNames?: boolean }) {
  if (lines.length === 0) {
    return <p className={`${cardClass} text-body text-ink-muted`}>No messages yet. Say hello below.</p>;
  }
  return (
    <ol aria-label="Messages" className="grid gap-2">
      {groupByDay(lines).map((day) => (
        <li key={day.label}>
          <p className="my-3 text-center">
            <span className="inline-block rounded-full bg-surface px-3 py-1 text-caption font-bold text-ink-muted shadow-panel">{day.label}</span>
          </p>
          <ol className="grid gap-2">
            {day.lines.map((l) => (
              <li key={l.id} className={`flex ${l.mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-[22px] px-4 py-2.5 shadow-panel sm:max-w-[70%] ${
                    l.mine ? "rounded-br-[8px] bg-brand text-on-brand" : "rounded-bl-[8px] bg-surface text-ink"
                  }`}
                >
                  {showNames && l.sender && <p className="text-caption font-bold text-brand">{l.sender}</p>}
                  <p className="whitespace-pre-wrap text-body [overflow-wrap:anywhere]">{l.body}</p>
                  <p className={`mt-1 text-right text-caption ${l.mine ? "text-white/85" : "text-ink-muted"}`}>
                    <span className="sr-only">{l.mine ? "You, " : ""}</span>
                    {timeLabel(l.created_at)}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ol>
  );
}
