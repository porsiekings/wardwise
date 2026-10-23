// Loading placeholders shaped like the real content, so nothing jumps when it arrives.

export function Loading({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div aria-hidden>{children}</div>
    </div>
  );
}

export function Bone({ className = "" }: { className?: string }) {
  return <div className={`rounded-[6px] bg-line motion-safe:animate-pulse ${className}`} />;
}

/** A form's worth of label-and-input pairs. */
export function FormSkeleton({ fields }: { fields: number }) {
  return (
    <div className="mt-6 space-y-5">
      {Array.from({ length: fields }, (_, i) => (
        <div key={i}>
          <Bone className="h-6 w-32" />
          <Bone className="mt-1 h-12 w-full" />
        </div>
      ))}
      <Bone className="h-12 w-full" />
    </div>
  );
}

/** A list of cards; the height matches the real card. */
export function CardListSkeleton({ count, cardHeight }: { count: number; cardHeight: string }) {
  return (
    <ul className="mt-6 space-y-3">
      {Array.from({ length: count }, (_, i) => (
        <li key={i}>
          <Bone className={`${cardHeight} w-full rounded-[12px]`} />
        </li>
      ))}
    </ul>
  );
}
