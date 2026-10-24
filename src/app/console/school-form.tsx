"use client";

import { useActionState, useState } from "react";
import type { FormState } from "./actions";
import { useGoTo } from "@/components/use-go-to";
import { normaliseHex } from "@/lib/colours";
import { errorClass, hintClass, inputClass, labelClass, primaryButtonClass } from "@/components/ui";

type Values = {
  name: string;
  short_name: string;
  subdomain: string;
  brand_color: string;
  tint_color: string;
  address: string;
};

const empty: Values = { name: "", short_name: "", subdomain: "", brand_color: "", tint_color: "", address: "" };

export function SchoolForm({
  action,
  initial,
  editing,
  submitLabel,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  initial?: Values;
  editing?: boolean;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  useGoTo(state);
  const [values, setValues] = useState<Values>(initial ?? empty);
  const set = (key: keyof Values) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));
  const fields = state.fields ?? {};

  const brand = normaliseHex(values.brand_color);
  const tint = normaliseHex(values.tint_color);

  return (
    <form action={formAction} className="mt-6 space-y-5" noValidate>
      <Field label="Full name" error={fields.name}>
        <input name="name" value={values.name} onChange={set("name")} className={inputClass} required />
      </Field>
      <Field label="Short name" hint="Used on small screens, for example Samdeb." error={fields.shortName}>
        <input
          name="short_name"
          value={values.short_name}
          onChange={set("short_name")}
          className={inputClass}
          required
        />
      </Field>
      <Field
        label="Web address"
        hint={
          editing
            ? "The web address cannot be changed, so links and ID cards keep working."
            : "Lowercase letters, numbers and hyphens, for example greenfield. It cannot be changed later."
        }
        error={fields.subdomain}
      >
        <input
          name="subdomain"
          value={values.subdomain}
          onChange={set("subdomain")}
          readOnly={editing}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={`${inputClass} ${editing ? "bg-surface-sunk" : ""}`}
          required
        />
      </Field>
      <Field label="Brand colour" hint="White text goes on it, for example #065F46." error={fields.brandColor}>
        <input
          name="brand_color"
          value={values.brand_color}
          onChange={set("brand_color")}
          placeholder="#065F46"
          autoCapitalize="characters"
          className={inputClass}
          required
        />
      </Field>
      <Field label="Tint colour" hint="A light shade for backgrounds, for example #ECFDF5." error={fields.tintColor}>
        <input
          name="tint_color"
          value={values.tint_color}
          onChange={set("tint_color")}
          placeholder="#ECFDF5"
          autoCapitalize="characters"
          className={inputClass}
          required
        />
      </Field>
      <Field label="Address (optional)">
        <input name="address" value={values.address} onChange={set("address")} className={inputClass} />
      </Field>

      {brand && (
        <div aria-hidden className="overflow-hidden rounded-[12px] border border-line">
          <p className="px-4 py-3 text-heading font-bold text-white" style={{ backgroundColor: brand }}>
            {values.name || "School name"}
          </p>
          <p className="px-4 py-3 text-body" style={{ backgroundColor: tint ?? "#FFFFFF" }}>
            Preview of the school&apos;s colours
          </p>
        </div>
      )}

      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={labelClass}>
      {label}
      {children}
      {hint && <span className={hintClass}>{hint}</span>}
      {error && <span className={errorClass}>{error}</span>}
    </label>
  );
}
