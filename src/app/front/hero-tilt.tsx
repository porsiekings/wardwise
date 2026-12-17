"use client";

import { useEffect } from "react";

// The opening scene turns gently towards a mouse. It only sets two CSS numbers (--tx, --ty,
// from -1 to 1) on the opening; front.css does the turning. Phones, touch screens and anyone
// who asked for "reduce motion" get the still scene, and this does nothing.
export function HeroTilt() {
  useEffect(() => {
    const hero = document.getElementById("top");
    if (!hero) return;
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;

    let frame = 0;
    const set = (x: number, y: number) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        hero.style.setProperty("--tx", x.toFixed(3));
        hero.style.setProperty("--ty", y.toFixed(3));
      });
    };
    const move = (e: PointerEvent) => {
      const r = hero.getBoundingClientRect();
      set(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    };
    const rest = () => set(0, 0);

    hero.classList.add("tilting");
    hero.addEventListener("pointermove", move);
    hero.addEventListener("pointerleave", rest);
    return () => {
      cancelAnimationFrame(frame);
      hero.classList.remove("tilting");
      hero.removeEventListener("pointermove", move);
      hero.removeEventListener("pointerleave", rest);
    };
  }, []);
  return null;
}
