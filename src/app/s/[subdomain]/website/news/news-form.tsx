"use client";

import { useActionState, useState } from "react";
import { ActionButton } from "@/components/action-button";
import { Field } from "@/components/field";
import { cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { deleteNews, saveNews, unpublishNews, type EditorState } from "../actions";
import { Saved } from "../details/details-form";
import { PhotoPicker } from "../photo-picker";

export type NewsValues = {
  title: string;
  body: string;
  event_date: string;
  image_path: string | null;
  image_alt: string;
  status: "draft" | "published";
};

export function NewsForm({
  subdomain,
  postId,
  initial,
  publicBase,
}: {
  subdomain: string;
  postId: string | null;
  initial: NewsValues;
  publicBase: string;
}) {
  const [state, action, pending] = useActionState<EditorState, FormData>(saveNews.bind(null, subdomain, postId), {});
  useGoTo(state);
  const [image, setImage] = useState(initial.image_path);
  const f = state.fields ?? {};
  const published = initial.status === "published";

  return (
    <>
      <form action={action} className="mt-6 space-y-5" noValidate>
        <Field label="Title" error={f.title}>
          <input name="title" defaultValue={initial.title} maxLength={140} required className={inputClass} />
        </Field>
        <Field
          label="Event date (optional)"
          hint="For events like sports day. Leave empty for ordinary news."
          error={f.event_date}
        >
          <input name="event_date" type="date" defaultValue={initial.event_date} className={inputClass} />
        </Field>
        <Field
          label="The story"
          hint="Leave a blank line between paragraphs. **Two stars** around words make them bold."
          error={f.body}
        >
          <textarea name="body" defaultValue={initial.body} rows={8} maxLength={20000} className={`${inputClass} py-3`} />
        </Field>
        <input type="hidden" name="image_path" value={image ?? ""} />
        <PhotoPicker kind="news" label="Photo (optional)" value={image} onChange={setImage} publicBase={publicBase} />
        {image && (
          <Field label="Describe the photo" hint="A few words for people who can't see it, e.g. “Students cheering on sports day”." error={f.image_alt}>
            <input name="image_alt" defaultValue={initial.image_alt} maxLength={200} className={inputClass} />
          </Field>
        )}
        <Saved state={state} />
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="submit" name="intent" value="publish" disabled={pending} className={primaryButtonClass}>
            {pending ? "Saving…" : published ? "Save and keep published" : "Publish"}
          </button>
          <button type="submit" name="intent" value="draft" disabled={pending} className={secondaryButtonClass}>
            {published ? "Save changes" : "Save as draft"}
          </button>
        </div>
      </form>
      {postId && (
        <section className={`${cardClass} mt-8 space-y-3`}>
          <h2 className="text-heading font-bold">More</h2>
          {published && (
            <ActionButton
              action={unpublishNews.bind(null, subdomain, postId)}
              label="Unpublish (hide from visitors)"
              pendingLabel="Saving…"
              className={secondaryButtonClass}
            />
          )}
          <ActionButton
            action={deleteNews.bind(null, subdomain, postId)}
            label="Delete this post"
            pendingLabel="Deleting…"
            className={secondaryButtonClass}
          />
        </section>
      )}
    </>
  );
}
