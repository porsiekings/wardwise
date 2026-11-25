import Link from "next/link";
import { CameraIcon } from "@/components/icons";
import { cardClass, pressClass } from "@/components/ui";

/** Shown to staff until they add a photo (Stage 10c-3): one tap to the photo page. */
export function PhotoReminder() {
  return (
    <Link
      href="/your-photo"
      className={`${cardClass} flex max-w-xl items-center gap-4 p-3.5 text-ink hover:shadow-lift ${pressClass}`}
    >
      <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-[16px] bg-brand-tint text-brand">
        <CameraIcon className="h-6 w-6" />
      </span>
      <span className="min-w-0 flex-1">
        <b className="block">Add your photo</b>
        <span className="block text-caption text-ink-muted">So everyone at school knows who you are. It takes a minute.</span>
      </span>
    </Link>
  );
}
