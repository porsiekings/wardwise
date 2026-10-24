"use client";

import Image from "next/image";
import { useId, useState, useSyncExternalStore } from "react";
import { errorClass, hintClass, secondaryButtonClass } from "@/components/ui";
import { uploadPhoto, type PhotoKind } from "./actions";

const noChanges = () => () => {};

const MAX_SIDE: Record<PhotoKind, number> = { logo: 512, prints: 1200, day: 1200, life: 1200, news: 1400, gallery: 1600 };

/** Shrinks a photo in the browser, so uploads stay small on slow data and pages stay fast. */
async function shrink(file: File, maxSide: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", 0.82));
  return blob ?? file;
}

/**
 * Picks, shrinks and uploads one photo. The admin must first confirm they have permission
 * to publish it: photos of students are children's personal data (NDPA).
 */
export function PhotoPicker({
  kind,
  value,
  onChange,
  label = "Photo",
  publicBase,
}: {
  kind: PhotoKind;
  value: string | null;
  onChange: (path: string | null) => void;
  label?: string;
  publicBase: string;
}) {
  const id = useId();
  const [permission, setPermission] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // On slow phones the page shows before its code is running; a photo chosen then would be
  // silently ignored. The button stays off until the picker is ready.
  const ready = useSyncExternalStore(noChanges, () => true, () => false);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!permission) {
      setError("Tick the box to confirm you have permission to publish this photo.");
      return;
    }
    setBusy(true);
    try {
      const blob = await shrink(file, MAX_SIDE[kind]);
      const form = new FormData();
      form.set("file", new File([blob], "photo", { type: blob.type || file.type }));
      form.set("permission", "yes");
      const result = await uploadPhoto(kind, form);
      if (result.error) setError(result.error);
      else if (result.path) onChange(result.path);
    } catch {
      setError("That photo couldn't be read. Try a different one.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-[12px] border border-line bg-surface-sunk p-3">
      <p className="text-body font-bold">{label}</p>
      {value ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Image
            src={`${publicBase}/${value}`}
            alt=""
            width={120}
            height={90}
            className="h-[90px] w-[120px] rounded-[6px] border border-line object-cover"
          />
          <button type="button" className={`${secondaryButtonClass} w-auto`} onClick={() => onChange(null)}>
            Remove photo
          </button>
        </div>
      ) : (
        <>
          <label className="mt-2 flex min-h-12 cursor-pointer items-start gap-3 text-body">
            <input
              type="checkbox"
              checked={permission}
              onChange={(e) => setPermission(e.target.checked)}
              className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-ink)]"
            />
            <span>
              I have permission to publish this photo: parents agreed, or no student can be identified.
            </span>
          </label>
          <label htmlFor={id} className={`${secondaryButtonClass} mt-2 w-auto cursor-pointer ${busy ? "opacity-60" : ""}`}>
            {busy ? "Uploading…" : "Choose a photo"}
          </label>
          <input
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={busy || !ready}
            onChange={(e) => pick(e.target.files?.[0])}
          />
          <span className={hintClass}>It&apos;s made smaller automatically before uploading.</span>
        </>
      )}
      {error && (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      )}
    </div>
  );
}
