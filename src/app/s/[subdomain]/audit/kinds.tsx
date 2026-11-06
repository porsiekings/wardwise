import type { Tone } from "@/components/app";
import { CardIcon, ChatIcon, GateIcon, PeopleIcon, ShieldIcon, StudentsIcon, WebsiteIcon } from "@/components/icons";
import type { EntryKind } from "./describe";

/** The colour and icon for each kind of audit log entry (home page activity and the audit log). */
export const KIND: Record<EntryKind, { tone: Tone; Icon: (p: { className?: string }) => React.ReactNode }> = {
  account: { tone: "blue", Icon: PeopleIcon },
  student: { tone: "brand", Icon: StudentsIcon },
  card: { tone: "gold", Icon: CardIcon },
  gate: { tone: "brand", Icon: GateIcon },
  message: { tone: "gold", Icon: ChatIcon },
  website: { tone: "purple", Icon: WebsiteIcon },
  owner: { tone: "red", Icon: ShieldIcon },
};
