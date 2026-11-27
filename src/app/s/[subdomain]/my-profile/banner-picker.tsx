"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { errorClass, primaryButtonClass, secondaryButtonClass, textButtonClass } from "@/components/ui";
import type { FamilyPhotoState } from "./actions";

// A parent's banner picture (step 9): any wide picture, cropped to the banner's shape and shrunk
// on the phone first (1600 × 600, WebP), so it uploads quickly on slow data.

const W = 1600;
const H = 600;

/** Crops the middle of a picture to 8:3 and shrinks it to at most 1600 × 600. */
export async function bannerFromFile(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const target = W / H;
  const sw = bitmap.width / bitmap.height > target ? bitmap.height * target : bitmap.width;
  const sh = bitmap.width / bitmap.height > target ? bitmap.height : bitmap.width / target;
  const scale = Math.min(1, W / sw);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - sw) / 2, (bitmap.height - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", 0.8));
  if (!blob) throw new Error("unreadable");
  return blob;
}

export function BannerPicker({
  currentUrl,
  save,
  remove,
}: {
  currentUrl: string | null;
  save: (form: FormData) => Promise<FamilyPhotoState>;
  remove: () => Promise<FamilyPhotoState>;
}) {
  const inputId = useId();
  const router = useRouter();
  const [chosen, setChosen] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState<"" | "reading" | "saving" | "removing">("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => (chosen ? URL.revokeObjectURL(chosen.url) : undefined), [chosen]);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy("reading");
    try {
      const blob = await bannerFromFile(file);
      setChosen({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError("That picture couldn't be read. Try a JPG or PNG picture.");
    } finally {
      setBusy("");
    }
  }

  async function run(kind: "saving" | "removing", action: () => Promise<FamilyPhotoState>) {
    setError(null);
    setBusy(kind);
    try {
      const result = await action();
      if (result.error) setError(result.error);
      else if (result.goTo) router.push(result.goTo);
    } catch {
      setError("The picture could not be saved. Check your internet connection and try again.");
    } finally {
      setBusy("");
    }
  }

  const shown = chosen?.url ?? currentUrl;
  return (
    <div className="grid gap-4">
      <div className="relative aspect-[8/3] w-full overflow-hidden rounded-[20px] bg-brand">
        {shown ? (
          // A local preview or a short-lived private link, never cached by the optimiser.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt={chosen ? "Your new banner" : "Your banner"} className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full place-items-center px-4 text-center font-bold text-on-brand">No banner yet: your home shows the school&apos;s colour</span>
        )}
        {busy === "reading" && <span className="absolute inset-0 grid place-items-center bg-white/70 font-bold">Getting it ready…</span>}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {chosen ? (
          <>
            <button
              type="button"
              disabled={busy !== ""}
              className={`${primaryButtonClass} sm:w-auto`}
              onClick={() => {
                const form = new FormData();
                form.set("file", new File([chosen.blob], "banner", { type: chosen.blob.type || "image/webp" }));
                return run("saving", () => save(form));
              }}
            >
              {busy === "saving" ? "Saving…" : "Save banner"}
            </button>
            <label htmlFor={inputId} className={`${secondaryButtonClass} cursor-pointer sm:w-auto`}>
              Choose another
            </label>
          </>
        ) : (
          <label htmlFor={inputId} className={`${primaryButtonClass} cursor-pointer sm:w-auto ${busy ? "opacity-60" : ""}`}>
            {currentUrl ? "Change banner" : "Choose a banner picture"}
          </label>
        )}
        {currentUrl && !chosen && (
          <button type="button" disabled={busy !== ""} onClick={() => run("removing", remove)} className={textButtonClass}>
            {busy === "removing" ? "Removing…" : "Remove banner"}
          </button>
        )}
      </div>
      <input id={inputId} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
      <p className="text-caption text-ink-muted">A wide picture works best, for example a landscape or your family. Only you see it.</p>
      {error && (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      )}
    </div>
  );
}
