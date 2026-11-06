"use client";

import { useActionState, useState } from "react";
import { ActionButton } from "@/components/action-button";
import { Field } from "@/components/field";
import {
  errorClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { fillTemplate, smsParts } from "@/lib/messaging/sandbox";
import {
  resetTemplate,
  saveBudget,
  saveTemplate,
  type MessageFormState,
} from "../../messages/actions";

const SAMPLE = { first_name: "Ada", time: "7:52 am", class: "JSS 1A" };

/** One message's wording, with a live preview and a count of SMS parts (FR-6.7). */
export function TemplateForm({
  kind,
  body,
  isDefault,
  school,
}: {
  kind: string;
  body: string;
  isDefault: boolean;
  school: string;
}) {
  const [state, action, pending] = useActionState<MessageFormState, FormData>(
    saveTemplate.bind(null, kind),
    {},
  );
  useGoTo(state);
  const [text, setText] = useState(body);
  const preview = fillTemplate(text, { school, ...SAMPLE });
  const parts = smsParts(preview);
  return (
    <>
      <form action={action} className="space-y-3">
        <Field
          label="Wording"
          hint="Fill-ins: {school}, {first_name}, {time}, {class}."
          error={state.fields?.body}
        >
          <textarea
            name="body"
            defaultValue={body}
            onInput={(e) => setText(e.currentTarget.value)}
            rows={3}
            maxLength={300}
            className={`${inputClass} min-h-[96px] py-3`}
          />
        </Field>
        <div className="rounded-[16px] bg-[#e9efe9] p-3">
          <p className="text-caption font-bold text-ink-muted">
            What a parent sees
          </p>
          <p className="mt-1 max-w-[34rem] rounded-[14px] rounded-tl-[4px] bg-white px-3 py-2 text-body shadow-sm">
            {preview}
          </p>
          <p
            className={`mt-2 text-caption font-bold ${parts > 1 ? "text-danger-ink" : "text-ink-muted"}`}
          >
            {preview.length} characters:{" "}
            {parts === 1
              ? "fits in one SMS"
              : `${parts} SMS messages, which costs more`}
          </p>
        </div>
        {state.error && (
          <p role="alert" className={errorClass}>
            {state.error}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={pending}
            className={`${primaryButtonClass} sm:w-auto`}
          >
            {pending ? "Saving…" : "Save wording"}
          </button>
        </div>
      </form>
      {/* Going back is a separate button, so it can't be mistaken for a save. It moves the page
          on itself, because it disappears once the wording is Wardwise's again. */}
      {!isDefault && (
        <div className="mt-3">
          <ActionButton
            action={resetTemplate.bind(null, kind)}
            label="Use Wardwise's wording"
            pendingLabel="Saving…"
            className={`${secondaryButtonClass} sm:w-auto`}
          />
        </div>
      )}
    </>
  );
}

export function BudgetForm({ budget }: { budget: number | null }) {
  const [state, action, pending] = useActionState<MessageFormState, FormData>(
    saveBudget,
    {},
  );
  useGoTo(state);
  return (
    <form action={action} className="space-y-4">
      <Field
        label="Monthly message limit"
        hint="You'll see a warning at 80% and at 100%. Messages keep going out. Leave empty for no limit."
        error={state.fields?.budget}
      >
        <input
          name="budget"
          inputMode="numeric"
          defaultValue={budget ?? ""}
          className={`${inputClass} sm:max-w-[14rem]`}
        />
      </Field>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className={`${secondaryButtonClass} sm:w-auto`}
      >
        {pending ? "Saving…" : "Save the limit"}
      </button>
    </form>
  );
}
