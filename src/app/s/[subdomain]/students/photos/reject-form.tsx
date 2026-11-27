"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { dangerButtonClass, errorClass, inputClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { decidePhoto, type FamilyPhotoState } from "../../my-profile/actions";

/** "Not suitable": the parent sees the reason and can send another. */
export function RejectForm({ requestId }: { requestId: string }) {
  const [state, action, pending] = useActionState<FamilyPhotoState, FormData>((_prev, form) => decidePhoto(requestId, false, form), {});
  useGoTo(state);
  return (
    <form action={action} className="grid gap-4">
      <Field label="Why can't it be used?" hint='The parent sees this. For example "Face not clear" or "Please use a plain background".'>
        <input name="reason" maxLength={120} required autoComplete="off" className={inputClass} />
      </Field>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={dangerButtonClass}>
        {pending ? "Sending…" : "Tell the parent"}
      </button>
    </form>
  );
}
