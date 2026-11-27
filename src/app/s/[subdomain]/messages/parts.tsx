import Link from "next/link";
import type { Tone } from "@/components/app";

// Small pieces shared by the Messages, wording, student and home pages.

export type MessageRow = {
  id: string;
  created_at: string;
  kind: string;
  channel: "push" | "whatsapp" | "sms";
  /** For an SMS sent instead of another message: what it stood in for. */
  fallback_channel?: "push" | "whatsapp" | null;
  to_phone: string;
  body: string;
  status: "queued" | "sending" | "sent" | "delivered" | "failed" | "not_sent";
  not_sent_reason: string | null;
  attempts: number;
  error: string | null;
  fallback_of: string | null;
  student_name: string | null;
  guardian_name: string | null;
};

export const KIND_LABEL: Record<string, string> = {
  check_in: "Arrived",
  check_in_late: "Arrived late",
  check_out: "Left school",
  check_out_early: "Left early",
  absence: "Absence alert",
  test_alert: "Test alert",
  chat_reply: "Chat reply",
  result_ready: "Result ready",
};
export const CHANNEL_LABEL: Record<MessageRow["channel"], string> = { push: "Push", whatsapp: "WhatsApp", sms: "SMS" };
export const STATUS: Record<MessageRow["status"], { label: string; tone: Tone }> = {
  queued: { label: "Waiting", tone: "gold" },
  sending: { label: "Sending", tone: "gold" },
  sent: { label: "Sent", tone: "blue" },
  delivered: { label: "Delivered", tone: "brand" },
  failed: { label: "Failed", tone: "red" },
  not_sent: { label: "Not sent", tone: "grey" },
};
export const REASON: Record<string, string> = {
  no_consent: "no consent recorded for this parent",
  parent_choice: "this parent turned these messages off",
};

export type Budget = { used: number; budget: number | null; level: "none" | "ok" | "near" | "reached" };

/** This month's messages against the school's limit (FR-6.9): a warning at 80% and 100%. */
export function BudgetNote({ budget, linked = false }: { budget: Budget; linked?: boolean }) {
  const { used, budget: limit, level } = budget;
  const text =
    level === "none"
      ? `${used.toLocaleString("en-NG")} messages this month. No monthly limit is set.`
      : level === "reached"
        ? `Monthly limit reached: ${used.toLocaleString("en-NG")} of ${limit!.toLocaleString("en-NG")} messages. Messages still go out; raise the limit or check the costs.`
        : level === "near"
          ? `Nearly at the monthly limit: ${used.toLocaleString("en-NG")} of ${limit!.toLocaleString("en-NG")} messages.`
          : `${used.toLocaleString("en-NG")} of ${limit!.toLocaleString("en-NG")} messages used this month.`;
  const warn = level === "near" || level === "reached";
  return (
    <p
      role={warn ? "alert" : undefined}
      className={`mb-4 rounded-[20px] px-5 py-3 font-bold shadow-panel ${warn ? "bg-danger-tint text-danger-ink" : "bg-surface text-ink"}`}
    >
      {text}{" "}
      {linked && (
        <Link href="/settings/messages" className="underline-offset-2 hover:underline">
          Change the limit
        </Link>
      )}
    </p>
  );
}
