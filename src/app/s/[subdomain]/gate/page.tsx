import type { CSSProperties } from "react";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Bone, Loading } from "@/components/skeleton";
import { unbounded } from "@/lib/brand-fonts";
import { isPeopleManager } from "@/lib/roles";
import { requireMember, schoolOrNotFound } from "../member";
import { SchoolMark } from "../school-shell";
import type { RecentScan } from "./actions";
import { GateScreen } from "./gate-screen";

// The gate screen (Stage 6, PRD 6.5). Gate officers land here straight after signing in
// (FR-5.1). Only gate officers, school admins and the proprietor may open it; the database
// checks this again on every scan.
export default function GatePage(props: PageProps<"/s/[subdomain]/gate">) {
  return (
    <Suspense fallback={<GateSkeleton />}>
      <Gate params={props.params} />
    </Suspense>
  );
}

type Status = { ready: boolean; start_time: string | null; late_after: string | null; close_time: string | null };

async function Gate({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (!["proprietor", "school_admin", "gate_officer"].includes(me.role)) redirect("/home");

  const [{ data: status }, { data: recent }] = await Promise.all([supabase.rpc("gate_status"), supabase.rpc("gate_recent")]);
  const s = (status as Status[] | null)?.[0];
  const brand = { "--color-brand": school.brand_color, "--color-brand-tint": school.tint_color } as CSSProperties;

  return (
    <div style={brand} className={`app-shell ${unbounded.variable} flex min-h-dvh flex-1 flex-col`}>
      <GateScreen
        mark={<SchoolMark school={school} />}
        schoolName={school.short_name}
        officerName={me.full_name}
        manager={isPeopleManager(me.role)}
        signsOutWhenIdle={me.role === "gate_officer"}
        ready={!!s?.ready}
        initialRecent={(recent as RecentScan[] | null) ?? []}
      />
    </div>
  );
}

function GateSkeleton() {
  return (
    <Loading label="Opening the gate">
      <div className="h-20 bg-ink" />
      <div className="mx-auto grid w-full max-w-6xl gap-4 p-4 lg:grid-cols-[1fr_360px]">
        <Bone className="h-[420px] w-full rounded-[28px]" />
        <Bone className="hidden h-[420px] w-full rounded-[24px] lg:block" />
      </div>
    </Loading>
  );
}
