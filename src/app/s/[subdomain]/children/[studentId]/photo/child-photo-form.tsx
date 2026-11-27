"use client";

import { useState } from "react";
import { PhotoPicker } from "../../../your-photo/photo-picker";
import { sendChildPhoto } from "../../../my-profile/actions";

// A parent's photo of their child (step 9): they agree the school may use it, then take or
// choose it. The school approves it before it shows anywhere.
export function ChildPhotoForm({ studentId, name, currentUrl }: { studentId: string; name: string; currentUrl: string | null }) {
  const [consent, setConsent] = useState(false);
  const first = name.split(" ")[0];
  return (
    <div className="grid gap-5">
      <label className="flex items-start gap-3 rounded-[16px] bg-surface-sunk p-4 font-bold">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--color-brand)]" />
        <span>
          I agree the school may use this photo on Wardwise and on {first}&apos;s ID card.
          <span className="mt-1 block text-caption font-normal text-ink-muted">
            The school checks it before it shows. Only {first}&apos;s parents and the school&apos;s staff can see it.
          </span>
        </span>
      </label>
      {consent ? (
        <PhotoPicker
          name={name}
          currentUrl={currentUrl}
          camera="environment"
          save={(form) => {
            form.set("consent", "on");
            return sendChildPhoto(studentId, form);
          }}
        />
      ) : (
        <p className="text-center text-body text-ink-muted">Tick the box above to take or choose a photo.</p>
      )}
    </div>
  );
}
