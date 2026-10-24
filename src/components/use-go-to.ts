"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Server actions never redirect on the server: that would skip the address routing in
// src/proxy.ts. They return "goTo" instead, and this moves the browser.
export function useGoTo(state: { goTo?: string }) {
  const router = useRouter();
  useEffect(() => {
    if (state.goTo) router.push(state.goTo);
  }, [state, router]);
}
