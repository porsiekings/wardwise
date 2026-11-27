import { Suspense } from "react";
import { createSessionClient } from "@/lib/supabase/server";

// How many chat messages are new to me (step 7), for the menus. Loaded after the page, so the
// menu never waits for it; nothing shows when there's nothing new.

async function unread() {
  const supabase = await createSessionClient();
  const { data } = await supabase.rpc("chat_unread_count");
  return Number(data) || 0;
}

async function Count() {
  const n = await unread();
  if (!n) return null;
  return (
    <span className="ml-auto grid h-7 min-w-7 place-items-center rounded-full bg-cta px-2 text-caption font-bold text-ink">
      {n > 99 ? "99+" : n}
      <span className="sr-only"> new</span>
    </span>
  );
}

async function Dot() {
  const n = await unread();
  if (!n) return null;
  return (
    <span className="absolute -right-2.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-cta px-1 text-[12px] font-bold leading-none text-ink">
      {n > 9 ? "9+" : n}
      <span className="sr-only"> new</span>
    </span>
  );
}

/** A count beside "Chats" in the side menu and the More list. */
export function UnreadCount() {
  return (
    <Suspense fallback={null}>
      <Count />
    </Suspense>
  );
}

/** A small count on the Chats icon in the phone's bottom bar. */
export function UnreadDot() {
  return (
    <Suspense fallback={null}>
      <Dot />
    </Suspense>
  );
}
