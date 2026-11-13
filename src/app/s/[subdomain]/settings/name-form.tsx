"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { errorClass, inputClass, secondaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { saveSchoolName, type NameFormState } from "./actions";

export function SchoolNameForm({ name, shortName }: { name: string; shortName: string }) {
  const [state, action, pending] = useActionState<NameFormState, FormData>(saveSchoolName, {});
  useGoTo(state);
  return (
    <form action={action} className="space-y-4">
      <Field label="School name" hint="Shown on the website and on ID cards." error={state.fields?.name}>
        <input name="name" defaultValue={name} maxLength={120} required className={inputClass} />
      </Field>
      <Field label="Short name" hint={`Starts every parent message, for example "${shortName}: Ada arrived at 7:42 am."`} error={state.fields?.short_name}>
        <input name="short_name" defaultValue={shortName} maxLength={40} required className={`${inputClass} sm:max-w-[20rem]`} />
      </Field>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${secondaryButtonClass} sm:w-auto`}>
        {pending ? "Saving…" : "Save the name"}
      </button>
    </form>
  );
}
