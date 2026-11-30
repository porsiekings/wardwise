"use server";

import { isDesignId } from "@/lib/card-designs";
import { createSessionClient } from "@/lib/supabase/server";

// Settings → ID card design (step 10). The database checks the role (proprietor or admin)
// and writes the audit line.

export type CardDesignState = { error?: string; goTo?: string };

export async function saveCardDesign(_prev: CardDesignState, form: FormData): Promise<CardDesignState> {
  const design = form.get("design");
  if (!isDesignId(design)) return { error: "Choose one of the four designs." };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("card_design_set", { p_design: design });
  if (error) {
    return {
      error: error.code === "42501" ? "Only the proprietor or a school admin can change the card design." : "That couldn't be saved. Check your internet connection and try again.",
    };
  }
  return { goTo: `/settings/cards?saved=${design}` };
}
