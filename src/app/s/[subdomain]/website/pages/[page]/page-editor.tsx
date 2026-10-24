"use client";

import { useActionState, useState } from "react";
import { cardClass, hintClass, inputClass, labelClass, primaryButtonClass } from "@/components/ui";
import { RichText } from "@/lib/rich-text";
import { savePage, type EditorState } from "../../actions";
import { Saved } from "../../details/details-form";

export function PageEditor({ subdomain, page, initial }: { subdomain: string; page: "about" | "admissions"; initial: string }) {
  const [text, setText] = useState(initial);
  const [state, action, pending] = useActionState<EditorState, FormData>(savePage.bind(null, subdomain, page), {});
  return (
    <form action={action} className="mt-6 space-y-4">
      <label className={labelClass}>
        Text
        <textarea
          name="body"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={14}
          maxLength={20000}
          className={`${inputClass} py-3 font-normal`}
        />
        <span className={hintClass}>
          Leave a blank line between paragraphs. Start a line with ## for a heading, - for a bullet point, or 1. for a
          numbered step. Put **two stars** around words to make them bold.
        </span>
      </label>
      <section className={cardClass} aria-label="Preview">
        <p className="text-caption font-bold text-ink-muted">Preview</p>
        {text.trim() ? (
          <RichText text={text} className="mt-2 text-body" />
        ) : (
          <p className="mt-2 text-body text-ink-muted">Start typing to see how the page will look.</p>
        )}
      </section>
      <Saved state={state} />
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Saving…" : "Save page"}
      </button>
    </form>
  );
}
