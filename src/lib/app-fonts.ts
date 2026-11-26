import { Bricolage_Grotesque } from "next/font/google";

// Look D (25 November 2026): the signed-in pages' headings and numbers, self-hosted by next/font.
// Not preloaded: every school page shares one starting point, and the public website must not
// download it (Lighthouse speed). Signed-in pages fetch it when a heading needs it.
export const bricolage = Bricolage_Grotesque({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-app-display", display: "swap", preload: false });
