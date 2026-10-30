"use client";

import { useActionState, useState } from "react";
import { Field } from "@/components/field";
import { cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { HOUSE_COLOURS, type SectionKey } from "@/lib/website-sections";
import { saveSection, type EditorState, type PhotoKind } from "../../actions";
import { Saved } from "../../details/details-form";
import { PhotoPicker } from "../../photo-picker";

type Item = Record<string, unknown>;
type FieldDef =
  | { name: string; label: string; kind: "text"; hint?: string; max: number; placeholder?: string }
  | { name: string; label: string; kind: "long"; hint?: string; max: number }
  | { name: string; label: string; kind: "number"; hint?: string }
  | { name: string; label: string; kind: "colour" }
  | { name: string; label: string; kind: "facts" }
  | { name: string; label: string; kind: "photo"; required?: boolean };

const SCHEMA: Record<SectionKey, { noun: string; blank: Item; fields: FieldDef[] }> = {
  prints: {
    noun: "Photo",
    blank: { path: null, caption: "" },
    fields: [
      { name: "path", label: "Photo", kind: "photo", required: true },
      { name: "caption", label: "Caption", kind: "text", max: 60, hint: "Written like a note on the back of a photo, e.g. “best friends, JSS 2”." },
    ],
  },
  day: {
    noun: "Moment",
    blank: { time: "", label: "", title: "", text: "", path: null },
    fields: [
      { name: "time", label: "Time", kind: "text", max: 5, placeholder: "7:30" },
      { name: "label", label: "One-word name", kind: "text", max: 14, placeholder: "Arrive" },
      { name: "title", label: "Title", kind: "text", max: 60 },
      { name: "text", label: "A sentence or two", kind: "long", max: 200 },
      { name: "path", label: "Photo (optional)", kind: "photo" },
    ],
  },
  houses: {
    noun: "House",
    blank: { name: "", value: "", colour: "brand", points: "" },
    fields: [
      { name: "name", label: "House name", kind: "text", max: 24, placeholder: "Green House" },
      { name: "value", label: "Value (optional)", kind: "text", max: 24, placeholder: "Courage" },
      { name: "colour", label: "Colour", kind: "colour" },
      { name: "points", label: "Points (optional)", kind: "number", hint: "Leave empty if you don't keep points." },
    ],
  },
  life: {
    noun: "Tab",
    blank: { tab: "", title: "", text: "", facts: [], path: null },
    fields: [
      { name: "tab", label: "Tab name", kind: "text", max: 20, placeholder: "Sports" },
      { name: "title", label: "Title", kind: "text", max: 60 },
      { name: "text", label: "Description", kind: "long", max: 300 },
      { name: "facts", label: "Up to 3 short points", kind: "facts" },
      { name: "path", label: "Photo (optional)", kind: "photo" },
    ],
  },
  quotes: {
    noun: "Quote",
    blank: { text: "", who: "" },
    fields: [
      { name: "text", label: "Quote", kind: "long", max: 220 },
      { name: "who", label: "Who said it", kind: "text", max: 60, placeholder: "Parent of a JSS 2 student" },
    ],
  },
};

const PHOTO_KIND: Record<SectionKey, PhotoKind> = { prints: "prints", day: "day", houses: "day", life: "life", quotes: "day" };

export function SectionEditor({
  subdomain,
  sectionKey,
  initial,
  limit,
  publicBase,
}: {
  subdomain: string;
  sectionKey: SectionKey;
  initial: Item[];
  limit: number;
  publicBase: string;
}) {
  const schema = SCHEMA[sectionKey];
  const [items, setItems] = useState<Item[]>(() =>
    initial.map((it) => ({ ...it, points: it.points === null || it.points === undefined ? "" : String(it.points) })),
  );
  const [state, action, pending] = useActionState<EditorState, FormData>(saveSection.bind(null, subdomain, sectionKey), {});

  const update = (i: number, name: string, value: unknown) =>
    setItems((list) => list.map((it, j) => (j === i ? { ...it, [name]: value } : it)));
  const move = (i: number, by: number) =>
    setItems((list) => {
      const next = [...list];
      const [it] = next.splice(i, 1);
      next.splice(i + by, 0, it);
      return next;
    });

  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="items" value={JSON.stringify(items)} />
      {items.length === 0 && (
        <p className="rounded-[12px] bg-surface p-6 text-body">
          Nothing here yet, so this part doesn&apos;t show on your homepage. Add the first {schema.noun.toLowerCase()} below.
        </p>
      )}
      {items.map((item, i) => (
        <fieldset key={i} className={`${cardClass} space-y-4`}>
          <legend className="sr-only">
            {schema.noun} {i + 1}
          </legend>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-heading font-bold" aria-hidden>
              {schema.noun} {i + 1}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={`${secondaryButtonClass} w-auto`} disabled={i === 0} onClick={() => move(i, -1)}>
                Move up
              </button>
              <button type="button" className={`${secondaryButtonClass} w-auto`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                Move down
              </button>
              <button type="button" className={`${secondaryButtonClass} w-auto`} onClick={() => setItems((l) => l.filter((_, j) => j !== i))}>
                Remove
              </button>
            </div>
          </div>
          {schema.fields.map((f) => {
            const value = item[f.name];
            if (f.kind === "photo") {
              return (
                <PhotoPicker
                  key={f.name}
                  kind={PHOTO_KIND[sectionKey]}
                  label={f.label}
                  value={(value as string | null) ?? null}
                  onChange={(p) => update(i, f.name, p)}
                  publicBase={publicBase}
                />
              );
            }
            if (f.kind === "colour") {
              return (
                <fieldset key={f.name}>
                  <legend className="text-body font-bold">{f.label}</legend>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {Object.entries(HOUSE_COLOURS).map(([key, c]) => (
                      <label
                        key={key}
                        className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border border-line-strong bg-surface px-2 text-caption font-bold has-[:checked]:border-ink has-[:checked]:ring-2 has-[:checked]:ring-ink"
                      >
                        <input type="radio" name={`colour-${i}`} value={key} checked={value === key} onChange={() => update(i, f.name, key)} className="sr-only" />
                        <span aria-hidden className="h-6 w-6 shrink-0 rounded-[12px] border border-ink" style={{ background: c.fill }} />
                        {c.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            }
            if (f.kind === "facts") {
              const facts = (value as string[]) ?? [];
              return (
                <fieldset key={f.name} className="space-y-2">
                  <legend className="text-body font-bold">{f.label}</legend>
                  {[0, 1, 2].map((n) => (
                    <input
                      key={n}
                      aria-label={`Point ${n + 1}`}
                      value={facts[n] ?? ""}
                      maxLength={60}
                      onChange={(e) => {
                        const next = [...facts];
                        next[n] = e.target.value;
                        update(i, f.name, next.slice(0, 3));
                      }}
                      className={inputClass}
                    />
                  ))}
                </fieldset>
              );
            }
            return (
              <Field key={f.name} label={f.label} hint={"hint" in f ? f.hint : undefined}>
                {f.kind === "long" ? (
                  <textarea
                    value={(value as string) ?? ""}
                    maxLength={f.max}
                    rows={3}
                    onChange={(e) => update(i, f.name, e.target.value)}
                    className={`${inputClass} py-3`}
                  />
                ) : (
                  <input
                    value={(value as string) ?? ""}
                    inputMode={f.kind === "number" ? "numeric" : undefined}
                    maxLength={f.kind === "text" ? f.max : 6}
                    placeholder={f.kind === "text" ? f.placeholder : undefined}
                    onChange={(e) => update(i, f.name, e.target.value)}
                    className={inputClass}
                  />
                )}
              </Field>
            );
          })}
        </fieldset>
      ))}
      {items.length < limit && (
        <button type="button" className={secondaryButtonClass} onClick={() => setItems((l) => [...l, { ...schema.blank }])}>
          Add a {schema.noun.toLowerCase()} ({items.length} of {limit})
        </button>
      )}
      <Saved state={state} />
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
