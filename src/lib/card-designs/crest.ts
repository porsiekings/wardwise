import { drawBack } from "./back";
import { bandColour, fit, photoOrInitials, WHITE, wrap, type Design } from "./pen";

// 3. Crest: the school colour across the whole card, a faint pattern, the logo large and faint
// behind, white writing, and the QR on its own white tile (so every scanner still reads it).
export const crest: Design = {
  id: "crest",
  name: "Crest",
  about: "Bold and proud: the school colour across the whole card, the logo large and faint behind, and the QR on a white tile.",
  portrait: false,
  front(pen, card, school) {
    const W = pen.width;
    const H = pen.height;
    const brand = bandColour(school, !!card.dayPass);
    pen.rect(0, 0, W, H, { fill: brand, role: "decor" });
    pen.pattern(0, 0, W, H, { colour: WHITE, opacity: 0.05 });
    if (school.hasLogo) pen.image("logo", W - 38, -9, 46, 46, { opacity: 0.12, role: "decor" });
    else pen.circle(W - 15, 13, 23, { fill: WHITE, opacity: 0.07, role: "decor" });

    // The school: logo, name and motto.
    let x = 4;
    if (school.hasLogo) {
      pen.rect(4, 4, 7.5, 7.5, { fill: WHITE, radius: 1.6 });
      pen.image("logo", 4.6, 4.6, 6.3, 6.3);
      x = 14;
    }
    const width = W - x - 4;
    if (school.motto) {
      pen.text(fit(pen, school.name, 10, true, width), x, 7.9, { size: 10, bold: true, colour: WHITE });
      pen.text(fit(pen, school.motto, 6.5, false, width), x, 11.6, { size: 6.5, colour: WHITE });
    } else {
      const lines = wrap(pen, school.name, 10, true, width, 2);
      lines.forEach((l, i) => pen.text(l, x, (lines.length === 1 ? 9.2 : 7.4) + i * 4, { size: 10, bold: true, colour: WHITE }));
    }

    // Photo with a white frame, bottom left.
    pen.rect(3.3, H - 4 - 24 - 0.7, 19.2 + 1.4, 24 + 1.4, { fill: WHITE, radius: 2.2 });
    photoOrInitials(pen, card, school, 4, H - 4 - 24, 19.2, 24, { radius: 1.6 });

    // The QR on a white tile, bottom right.
    const tile = 25;
    const tx = W - 3.4 - tile;
    const ty = H - 3.4 - tile;
    pen.rect(tx, ty, tile, tile, { fill: WHITE, radius: 2 });
    pen.qr(card.token, tx + 1, ty + 1, tile - 2);

    // The child's details, from the bottom up so they sit level with the photo.
    const dx = 26.5;
    const dw = tx - 2 - dx;
    const lines: [string, number, boolean][] = [];
    if (card.dayPass) for (const l of wrap(pen, card.dayPass, 6.5, true, dw, 2)) lines.push([l, 6.5, true]);
    for (const l of wrap(pen, card.fullName, 9.5, true, dw, card.dayPass ? 2 : 3)) lines.push([l, 9.5, true]);
    if (card.classLabel) lines.push([fit(pen, card.classLabel, 8.5, true, dw), 8.5, true]);
    lines.push([fit(pen, card.admissionNo, 7, false, dw), 7, false]);
    let y = H - 5.2;
    for (const [text, size, bold] of lines.reverse()) {
      pen.text(text, dx, y, { size, bold, colour: WHITE });
      y -= size >= 9 ? 3.9 : 3.5;
    }
  },
  back: (pen, school, dayPass) => drawBack(pen, school, dayPass, "dark"),
};
