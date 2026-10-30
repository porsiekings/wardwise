"use client";

import { useActionState, useState } from "react";
import { Field } from "@/components/field";
import { cardClass, errorClass, inputClass, primaryButtonClass } from "@/components/ui";
import { saveDetails, setLogo, type EditorState } from "../actions";
import { PhotoPicker } from "../photo-picker";

type Values = Record<
  "motto" | "welcome" | "address" | "office_hours" | "phone" | "whatsapp" | "email" | "facebook_url" | "instagram_url",
  string
>;

export function Saved({ state }: { state: EditorState }) {
  if (state.notice) {
    return (
      <p role="status" className="rounded-[12px] bg-success-tint px-4 py-3 text-body text-success-ink">
        {state.notice}
      </p>
    );
  }
  if (state.error) {
    return (
      <div role="alert" className="rounded-[12px] bg-danger-tint px-4 py-3 text-body text-danger-ink">
        <p className="font-bold">{state.error}</p>
        {state.errors && (
          <ul className="mt-2 list-disc pl-5">
            {state.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
      </div>
    );
  }
  return null;
}

export function DetailsForm({ subdomain, initial }: { subdomain: string; initial: Values }) {
  const [state, action, pending] = useActionState<EditorState, FormData>(saveDetails.bind(null, subdomain), {});
  const f = state.fields ?? {};
  const input = (name: keyof Values, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input name={name} defaultValue={initial[name]} className={inputClass} {...extra} />
  );

  return (
    <form action={action} className="mt-6 space-y-5" noValidate>
      <Field label="Motto" hint="The big words at the top of your homepage." error={f.motto}>
        {input("motto", { maxLength: 120 })}
      </Field>
      <Field label="Welcome" hint="One or two sentences under the motto." error={f.welcome}>
        <textarea name="welcome" defaultValue={initial.welcome} rows={3} maxLength={400} className={`${inputClass} py-3`} />
      </Field>
      <Field label="Address" error={f.address}>
        <textarea name="address" defaultValue={initial.address} rows={2} maxLength={300} className={`${inputClass} py-3`} />
      </Field>
      <Field label="Office hours" hint="For example: Monday to Friday, 7:30 am to 4:00 pm" error={f.office_hours}>
        {input("office_hours")}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Phone" error={f.phone}>
          {input("phone", { inputMode: "tel", placeholder: "0803 123 4567" })}
        </Field>
        <Field label="WhatsApp" error={f.whatsapp}>
          {input("whatsapp", { inputMode: "tel", placeholder: "0803 123 4567" })}
        </Field>
      </div>
      <Field label="Email" error={f.email}>
        {input("email", { type: "email", autoCapitalize: "none" })}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Facebook link (optional)" error={f.facebook_url}>
          {input("facebook_url", { placeholder: "https://facebook.com/…" })}
        </Field>
        <Field label="Instagram link (optional)" error={f.instagram_url}>
          {input("instagram_url", { placeholder: "https://instagram.com/…" })}
        </Field>
      </div>
      <Saved state={state} />
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Saving…" : "Save details"}
      </button>
    </form>
  );
}

export function LogoEditor({ subdomain, current, publicBase }: { subdomain: string; current: string | null; publicBase: string }) {
  const [path, setPath] = useState(current);
  const [state, setState] = useState<EditorState>({});
  const change = async (next: string | null) => {
    setPath(next);
    setState(await setLogo(subdomain, next));
  };
  return (
    <section className={`${cardClass} mt-6 space-y-3`}>
      <h2 className="text-heading font-bold">Logo</h2>
      <p className="text-body text-ink-muted">Shown in the top corner of every page. A square logo works best.</p>
      <PhotoPicker kind="logo" value={path} onChange={change} label="School logo" publicBase={publicBase} />
      {state.error && <p role="alert" className={errorClass}>{state.error}</p>}
      {state.notice && <p role="status" className="text-body text-success-ink">{state.notice}</p>}
    </section>
  );
}
