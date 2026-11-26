// Text on colour must be readable (look D, 25 November 2026).
//
// axe can't judge text that sits on a gradient, a photo or another element (it reports it as
// "needs review"), which is how "Your children" and "Your school" ended up dark-on-green. This check
// takes each of those texts, hides the letters, photographs what is really behind them, and
// measures the contrast against the pixels: at least 4.5:1, or 3:1 for large text (WCAG 1.4.3).
import type { Page } from "@playwright/test";
import type { AxeResults } from "axe-core";
import sharp from "sharp";

const luminance = (r: number, g: number, b: number) => {
  const c = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
};
const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

export async function textOnColourProblems(page: Page, axe: AxeResults) {
  // The first 40 are plenty: repeated rows (a long list of children) look the same.
  const nodes = axe.incomplete.filter((r) => r.id === "color-contrast").flatMap((r) => r.nodes).slice(0, 40);
  const problems: string[] = [];
  for (const node of nodes) {
    const selector = node.target.join(" ");
    const el = page.locator(selector).first();
    if (!(await el.isVisible().catch(() => false))) continue;
    const info = await el.evaluate((e) => {
      const s = getComputedStyle(e);
      // Let the browser turn any colour format (rgb, oklab, color(srgb ...)) into plain red, green, blue.
      const ctx = document.createElement("canvas").getContext("2d")!;
      ctx.fillStyle = s.color;
      ctx.fillRect(0, 0, 1, 1);
      const px = ctx.getImageData(0, 0, 1, 1).data;
      const m = [px[0], px[1], px[2], px[3] / 255];
      const size = parseFloat(s.fontSize);
      const bold = Number(s.fontWeight) >= 700;
      return { rgb: m.slice(0, 3), alpha: m[3] ?? 1, large: size >= 24 || (size >= 18.66 && bold), text: (e.textContent ?? "").trim().slice(0, 40) };
    });
    if (info.alpha < 0.1 || !info.text) continue;
    // Hide the letters (and anything inside), photograph the background, then put them back.
    await el.evaluate((e) => {
      for (const n of [e, ...Array.from(e.querySelectorAll<HTMLElement>("*"))] as HTMLElement[]) {
        n.dataset.contrastWas = n.getAttribute("style") ?? "";
        n.style.setProperty("color", "transparent", "important");
        n.style.setProperty("-webkit-text-fill-color", "transparent", "important");
        n.style.setProperty("text-shadow", "none", "important");
      }
    });
    // Only the area behind the letters themselves counts, line by line (not the whole box).
    // One photo per text, of the box around its lines, taken with the text in view.
    await el.scrollIntoViewIfNeeded().catch(() => {});
    const rects = await el.evaluate((e) => {
      const out: { x: number; y: number; width: number; height: number }[] = [];
      const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for (let t = walker.nextNode(); t && out.length < 8; t = walker.nextNode()) {
        if (!t.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(t);
        for (const r of Array.from(range.getClientRects())) {
          if (r.width >= 2 && r.height >= 2) out.push({ x: r.x, y: r.y, width: r.width, height: r.height });
        }
      }
      return out;
    });
    const view = page.viewportSize()!;
    const box = rects.length
      ? {
          x: Math.max(0, Math.floor(Math.min(...rects.map((r) => r.x)))),
          y: Math.max(0, Math.floor(Math.min(...rects.map((r) => r.y)))),
          right: Math.min(view.width, Math.ceil(Math.max(...rects.map((r) => r.x + r.width)))),
          bottom: Math.min(view.height, Math.ceil(Math.max(...rects.map((r) => r.y + r.height)))),
        }
      : null;
    const shot =
      box && box.right - box.x >= 2 && box.bottom - box.y >= 2
        ? await page
            .screenshot({ clip: { x: box.x, y: box.y, width: box.right - box.x, height: box.bottom - box.y }, animations: "disabled" })
            .catch(() => null)
        : null;
    await el.evaluate((e) => {
      for (const n of [e, ...Array.from(e.querySelectorAll<HTMLElement>("*"))] as HTMLElement[]) {
        const was = n.dataset.contrastWas ?? "";
        if (was) n.setAttribute("style", was);
        else n.removeAttribute("style");
        delete n.dataset.contrastWas;
      }
    });
    if (!shot || !box) continue;
    const text = luminance(info.rgb[0], info.rgb[1], info.rgb[2]);
    const ratios: number[] = [];
    const { data, info: img } = await sharp(shot).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    // Screenshots may be taken at a higher pixel density: map each pixel back to page coordinates.
    const sx = img.width / (box.right - box.x), sy = img.height / (box.bottom - box.y);
    for (let py = 0; py < img.height; py++) {
      for (let px = 0; px < img.width; px++) {
        const x = box.x + px / sx, y = box.y + py / sy;
        if (!rects.some((r) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height)) continue;
        const i = (py * img.width + px) * 3;
        ratios.push(ratio(text, luminance(data[i], data[i + 1], data[i + 2])));
      }
    }
    ratios.sort((a, b) => a - b);
    // The worst tenth of the background decides (a stray edge pixel doesn't).
    const worst = ratios[Math.floor(ratios.length * 0.1)];
    const need = info.large ? 3 : 4.5;
    if (worst < need) problems.push(`"${info.text}" is ${worst.toFixed(1)}:1 on its background (needs ${need}:1)`);
  }
  return problems;
}
