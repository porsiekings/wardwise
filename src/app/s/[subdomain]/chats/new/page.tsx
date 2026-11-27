import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EmptyState, Row, RowList, SectionTitle } from "@/components/app";
import { ChatIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { initials } from "@/lib/students";
import { requireMember, schoolOrNotFound } from "../../member";
import { SchoolShell } from "../../school-shell";
import { StartButton } from "../chat-parts";

// Starting a chat (step 7): only the people I may write to, each with the reason.
export default function NewChatPage(props: PageProps<"/s/[subdomain]/chats/new">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading who you can write to">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-72 w-full rounded-[28px]" />
          </div>
        </Loading>
      }
    >
      <NewChat params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

type Contact = { id: string; name: string; reason: string; is_office: boolean };

async function NewChat({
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
  const { data } = await supabase.rpc("chat_contacts");
  const all = (data as Contact[] | null) ?? [];
  const find = typeof query.q === "string" ? query.q.trim().toLowerCase() : "";
  const contacts = find.length >= 2 ? all.filter((c) => `${c.name} ${c.reason}`.toLowerCase().includes(find)) : all;
  const parent = me.role === "parent";
  const teachers = contacts.filter((c) => !c.is_office);
  const office = contacts.filter((c) => c.is_office);
  const row = (c: Contact) => (
    <Row
      key={c.id}
      lead={
        <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-tint font-display text-[16px] font-extrabold text-brand">
          {initials(c.name)}
        </span>
      }
      title={c.name}
      detail={c.reason.charAt(0).toUpperCase() + c.reason.slice(1)}
      trail={<StartButton otherId={c.id} name={c.name} />}
    />
  );

  return (
    <SchoolShell
      school={school}
      me={me}
      current="chats"
      title="New chat"
      subtitle={parent ? "Your child's teachers and the school office" : "Families you can write to"}
      back={{ href: "/chats", label: "Back to chats" }}
      hero={
        all.length > 8 ? (
          <form role="search" action="/chats/new">
            <label htmlFor="chat-find" className="sr-only">
              Find a name
            </label>
            <input
              id="chat-find"
              name="q"
              defaultValue={find}
              placeholder="Find a name or a child"
              className="block min-h-[52px] w-full rounded-[16px] border-0 bg-white px-4 text-body text-ink"
            />
          </form>
        ) : undefined
      }
    >
      {contacts.length === 0 ? (
        <div className={cardClass}>
          <EmptyState title={find ? "Nobody found" : "Nobody to write to yet"} icon={<ChatIcon />}>
            {find
              ? "Check the spelling, or search for the child's first name."
              : parent
                ? "Your child's teachers appear here once the school has given them their classes."
                : "Families appear here once you lead a class or teach a subject in one."}
          </EmptyState>
        </div>
      ) : (
        <>
          {teachers.length > 0 && (
            <>
              <SectionTitle>{parent ? "Your child's teachers" : "Families"}</SectionTitle>
              <RowList>{teachers.map(row)}</RowList>
            </>
          )}
          {office.length > 0 && (
            <>
              <SectionTitle>School office</SectionTitle>
              <RowList>{office.map(row)}</RowList>
            </>
          )}
        </>
      )}
    </SchoolShell>
  );
}
