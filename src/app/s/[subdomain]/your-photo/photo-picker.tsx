"use client";

import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { errorClass, chipButtonClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { initials } from "@/lib/students";
import type { PhotoState } from "./actions";

const noChanges = () => () => {};

/**
 * Take or choose a staff photo, see it, then save. The photo is shrunk on the phone first, so
 * it uploads quickly on slow data. Used on "Your photo" and on a staff member's People page.
 */
export function PhotoPicker({
  name,
  currentUrl,
  save,
  remove,
  camera = "user",
}: {
  name: string;
  currentUrl: string | null;
  save: (form: FormData) => Promise<PhotoState>;
  remove?: () => Promise<PhotoState>;
  /** "user": the front camera (your own photo); "environment": the back camera (someone else's). */
  camera?: "user" | "environment";
}) {
  const cameraId = useId();
  const galleryId = useId();
  const router = useRouter();
  const ready = useSyncExternalStore(noChanges, () => true, () => false);
  const [chosen, setChosen] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState<"" | "reading" | "saving" | "removing">("");
  const [error, setError] = useState<string | null>(null);

  // Free the preview when it is replaced or the page closes.
  useEffect(() => () => (chosen ? URL.revokeObjectURL(chosen.url) : undefined), [chosen]);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy("reading");
    try {
      const blob = await shrinkPhoto(file, 600);
      setChosen({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError("That photo couldn't be read. Try a JPG or PNG photo.");
    } finally {
      setBusy("");
    }
  }

  async function run(kind: "saving" | "removing", action: () => Promise<PhotoState>) {
    setError(null);
    setBusy(kind);
    try {
      const result = await action();
      if (result.error) setError(result.error);
      else if (result.goTo) router.push(result.goTo);
    } catch {
      setError("The photo could not be saved. Check your internet connection and try again.");
    } finally {
      setBusy("");
    }
  }

  function saveChosen() {
    if (!chosen) return;
    const form = new FormData();
    form.set("file", new File([chosen.blob], "photo", { type: chosen.blob.type || "image/webp" }));
    return run("saving", () => save(form));
  }

  const shown = chosen?.url ?? currentUrl;
  const disabled = !ready || busy !== "";

  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative">
        {shown ? (
          // A plain img: a local preview or a short-lived private link, never cached by the optimiser.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={shown}
            alt={chosen ? "Your new photo" : `${name}'s photo`}
            width={160}
            height={160}
            className="h-40 w-40 rounded-full object-cover shadow-[0_18px_40px_-18px_rgb(16_24_40/0.55)] ring-4 ring-surface"
          />
        ) : (
          <span
            aria-hidden
            className="grid h-40 w-40 place-items-center rounded-full bg-brand-tint font-display text-[48px] text-brand ring-4 ring-surface"
          >
            {initials(name)}
          </span>
        )}
        {busy === "reading" && (
          <span className="absolute inset-0 grid place-items-center rounded-full bg-white/70 text-body font-bold">Getting it ready…</span>
        )}
      </div>

      <p aria-live="polite" className="mt-3 min-h-6 text-body text-ink-muted">
        {chosen ? "Happy with it? Save it, or choose another." : ""}
      </p>

      <div className="mt-2 flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
        {chosen ? (
          <>
            <button type="button" onClick={saveChosen} disabled={disabled} className={`${primaryButtonClass} sm:w-auto`}>
              {busy === "saving" ? "Saving…" : "Save photo"}
            </button>
            <label htmlFor={galleryId} className={`${secondaryButtonClass} cursor-pointer sm:w-auto ${disabled ? "opacity-60" : ""}`}>
              Choose another
            </label>
          </>
        ) : (
          <>
            <label htmlFor={cameraId} className={`${primaryButtonClass} cursor-pointer sm:w-auto ${disabled ? "opacity-60" : ""}`}>
              Take a photo
            </label>
            <label htmlFor={galleryId} className={`${secondaryButtonClass} cursor-pointer sm:w-auto ${disabled ? "opacity-60" : ""}`}>
              Choose from gallery
            </label>
          </>
        )}
      </div>
      {/* The front camera on phones; on a laptop this opens the file picker. */}
      <input
        id={cameraId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture={camera}
        className="sr-only"
        disabled={disabled}
        onChange={(e) => pick(e.target.files?.[0])}
      />
      <input
        id={galleryId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        disabled={disabled}
        onChange={(e) => pick(e.target.files?.[0])}
      />

      {remove && currentUrl && !chosen && (
        <button type="button" onClick={() => run("removing", remove)} disabled={disabled} className={`${chipButtonClass} mt-4`}>
          {busy === "removing" ? "Removing…" : "Remove photo"}
        </button>
      )}
      {error && (
        <p role="alert" className={`${errorClass} mt-3`}>
          {error}
        </p>
      )}
    </div>
  );
}
