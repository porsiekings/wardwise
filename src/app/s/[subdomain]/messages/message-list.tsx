import { Pill } from "@/components/app";
import { cardClass } from "@/components/ui";
import { timeOf } from "@/lib/gate";
import { CHANNEL_LABEL, KIND_LABEL, REASON, STATUS, type MessageRow } from "./parts";

/** A short list of recent messages, for a student's or parent's record (FR-6.8). */
export function MessageList({ rows, empty }: { rows: MessageRow[]; empty: string }) {
  if (rows.length === 0) return <p className={`${cardClass} text-body text-ink-muted`}>{empty}</p>;
  return (
    <ul className={`${cardClass} divide-y divide-line p-1.5`}>
      {rows.map((m) => (
        <li key={m.id} className="px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold">{KIND_LABEL[m.kind] ?? m.kind}</span>
            <span className="text-caption text-ink-muted">
              {new Date(m.created_at).toLocaleDateString("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "short" })},{" "}
              {timeOf(m.created_at)} · {CHANNEL_LABEL[m.channel] ?? m.channel}
            </span>
            <span className="ml-auto">
              <Pill tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Pill>
            </span>
          </div>
          <p className="mt-1 text-caption text-ink-muted [overflow-wrap:anywhere]">{m.body}</p>
          {m.not_sent_reason && <p className="mt-1 text-caption font-bold">Not sent: {REASON[m.not_sent_reason] ?? m.not_sent_reason}.</p>}
        </li>
      ))}
    </ul>
  );
}
