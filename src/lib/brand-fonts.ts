import { Bricolage_Grotesque, Caveat, Unbounded } from "next/font/google";

// The two display fonts shared by the public website and the signed-in pages (self-hosted by next/font).
// One Unbounded weight keeps the file small. The handwriting font only dresses short notes,
// so it never delays the first screen: no preload, and the system font stays if it arrives late.
export const unbounded = Unbounded({ subsets: ["latin"], weight: "700", variable: "--font-unbounded", display: "swap" });
// Look D (25 November 2026): the signed-in pages' headings and numbers.
export const bricolage = Bricolage_Grotesque({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-app-display", display: "swap" });
export const caveat = Caveat({ subsets: ["latin"], weight: ["700"], variable: "--font-caveat", display: "optional", preload: false });
