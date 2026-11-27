"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { errorClass, primaryButtonClass, chipButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { CHAT_MAX } from "@/lib/chats";
import { sendChat, startChat, type ChatState } from "./actions";

// The moving parts of a chat (step 7): the box to write in, and starting a chat from the list.

/** The box at the bottom of a chat. Enter adds a new line; the Send button sends. */
export function Composer({ chatId }: { chatId: string }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [length, setLength] = useState(0);
  const [state, action, pending] = useActionState<ChatState, FormData>(sendChat.bind(null, chatId), {});

  // Sent: empty the box and show the new message.
  useEffect(() => {
    if (!state.sent) return;
    form.current?.reset();
    router.refresh();
  }, [state.sent, router]);

  return (
    <form ref={form} action={action} onReset={() => setLength(0)} className="grid gap-2">
      <label htmlFor="chat-body" className="sr-only">
        Your message
      </label>
      {/* Phones: the box takes the full width and Send sits under it; wider screens: side by side. */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <textarea
          id="chat-body"
          name="body"
          rows={2}
          maxLength={CHAT_MAX}
          required
          placeholder="Write a message"
          onChange={(e) => setLength(e.target.value.length)}
          className="block min-h-[52px] w-full resize-y rounded-[18px] border-2 border-line-strong bg-surface px-4 py-3 text-body text-ink hover:border-ink focus:border-ink"
        />
        <button type="submit" disabled={pending || length === 0} className={`${primaryButtonClass} shrink-0 px-6 sm:w-auto`}>
          {pending ? "Sending…" : "Send"}
        </button>
      </div>
      {length > CHAT_MAX - 200 && (
        <p className="text-caption text-ink-muted" aria-live="polite">
          {CHAT_MAX - length} letters left
        </p>
      )}
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
    </form>
  );
}

/** "Write" on a contact: opens the chat with them, starting it if needed. */
export function StartButton({ otherId, name }: { otherId: string; name: string }) {
  const [state, setState] = useState<ChatState>({});
  const [pending, start] = useTransition();
  useGoTo(state);
  return (
    <div>
      <button
        type="button"
        aria-label={`Write to ${name}`}
        disabled={pending}
        className={chipButtonClass}
        onClick={() => start(async () => setState(await startChat(otherId)))}
      >
        {pending ? "Opening…" : "Write"}
      </button>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
    </div>
  );
}

/** Keeps the newest message in view: when the chat opens and when a new message arrives. */
export function ScrollToEnd({ count }: { count: number }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [count]);
  return <div ref={end} />;
}
