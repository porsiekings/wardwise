"use client";

import Image from "next/image";
import { useState } from "react";
import { Field } from "@/components/field";
import { cardClass, errorClass, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { addGalleryPhoto, moveGalleryPhoto, removeGalleryPhoto, type EditorState } from "../actions";
import { PhotoPicker } from "../photo-picker";

type Photo = { id: string; image_path: string; caption: string };

export function GalleryManager({ subdomain, photos, publicBase }: { subdomain: string; photos: Photo[]; publicBase: string }) {
  const [path, setPath] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [state, setState] = useState<EditorState>({});
  const [busy, setBusy] = useState(false);
  useGoTo(state);

  const run = async (fn: () => Promise<EditorState>) => {
    setBusy(true);
    const result = await fn();
    setState(result);
    setBusy(false);
  };
  const move = (i: number, by: number) => {
    const ids = photos.map((p) => p.id);
    const [id] = ids.splice(i, 1);
    ids.splice(i + by, 0, id);
    run(() => moveGalleryPhoto(subdomain, ids));
  };

  return (
    <div className="mt-6 space-y-6">
      <section className={`${cardClass} space-y-4`}>
        <h2 className="text-heading font-bold">Add a photo</h2>
        <PhotoPicker kind="gallery" value={path} onChange={setPath} label="Photo" publicBase={publicBase} />
        <Field label="Caption" hint="A few words about the photo. Also read aloud for people who can't see it.">
          <input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={200} className={inputClass} />
        </Field>
        <button
          type="button"
          className={primaryButtonClass}
          disabled={!path || busy}
          onClick={() => path && run(() => addGalleryPhoto(subdomain, path, caption))}
        >
          {busy ? "Saving…" : "Add to gallery"}
        </button>
        {state.error && (
          <p role="alert" className={errorClass}>
            {state.error}
          </p>
        )}
      </section>

      {photos.length === 0 ? (
        <p className="rounded-[12px] bg-surface p-6 text-body">No photos yet. Add your first one above.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {photos.map((p, i) => (
            <li key={p.id} className={`${cardClass} space-y-3`}>
              <Image
                src={`${publicBase}/${p.image_path}`}
                alt={p.caption}
                width={400}
                height={300}
                className="aspect-[4/3] w-full rounded-[12px] object-cover"
              />
              <p className="text-body font-bold">{p.caption}</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className={secondaryButtonClass} disabled={busy || i === 0} aria-label={`Move up: ${p.caption}`} onClick={() => move(i, -1)}>
                  Move up
                </button>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={busy || i === photos.length - 1}
                  aria-label={`Move down: ${p.caption}`}
                  onClick={() => move(i, 1)}
                >
                  Move down
                </button>
              </div>
              <button type="button" className={secondaryButtonClass} disabled={busy}
                aria-label={`Remove: ${p.caption}`}
                onClick={() => run(() => removeGalleryPhoto(subdomain, p.id))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
