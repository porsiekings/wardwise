"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { FormState } from "./actions";

/** Moves the browser when an action says where to go next (see actions.ts). */
export function useGoTo(state: FormState) {
  const router = useRouter();
  useEffect(() => {
    if (state.goTo) router.push(state.goTo);
  }, [state, router]);
}
