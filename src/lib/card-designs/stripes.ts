import { drawBack } from "./back";
import { bandColour, fit, houseBands, INK, MUTED, photoOrInitials, WHITE, wrap, type Design } from "./pen";

// 4. House stripes: white and calm, the house colours as a stripe down the left edge, a round
// photo, and the class and admission number as neat chips.
export const stripes: Design = {
  id: "stripes",
  name: "House stripes",
  about: "White and calm, with the house colours down the left edge, a round photo, and the class and number as neat chips.",
  portrait: false,
  front(pen, card, school) {
    const W = pen.width;
    const H = pen.height;
    const brand = bandColour(school, !!card.dayPass);
    pen.rect(0, 0, W, H, { fill: WHITE, role: "decor" });
    houseBands(pen, school.houses, 0, 0, 3.2, H, false);

    // The school's name (in its colour) and logo.
    const logo = school.hasLogo ? 6.5 : 0;
    if (logo) pen.image("logo", W - 4 - logo, 3.4, logo, logo);
    const width = W - 7 - 4 - (logo ? logo + 2 : 0);
    pen.text(fit(pen, school.name, 10, true, width), 7, 7.8, { size: 10, bold: true, colour: brand });
    if (school.motto) pen.text(fit(pen, school.motto, 6.5, false, width), 7, 11.4, { size: 6.5, colour: MUTED });

    // A round photo with two rings.
    const r = 11;
    const cx = 7 + r + 0.5;
    const cy = 26;
    pen.circle(cx, cy, r + 1.5, { fill: brand });
    pen.circle(cx, cy, r + 0.8, { fill: school.tint });
    photoOrInitials(pen, card, school, cx - r, cy - r, 2 * r, 2 * r, { round: true });

    // The QR, bottom right.
    const qr = 24;
    const qx = W - 4 - qr;
    pen.qr(card.token, qx, H - 4 - qr, qr);

    // Chips: class, admission number and, on a day pass, the day.
    const chipX = 33;
    const chipMax = qx - 2 - chipX;
    let y = 16.5;
    const chip = (text: string, bold: boolean, fill: string, colour: string, max = chipMax) => {
      const t = fit(pen, text, 7.5, bold, max - 4);
      pen.rect(chipX, y, pen.measure(t, 7.5, bold) + 4, 5, { fill, radius: 2.5 });
      pen.text(t, chipX + 2, y + 3.45, { size: 7.5, bold, colour });
      y += 6.2;
    };
    // A day pass shows its day first, above the QR, where there's room for it.
    if (card.dayPass) chip(card.dayPass, true, INK, WHITE, W - 4 - chipX);
    if (card.classLabel) chip(card.classLabel, true, school.tint, card.dayPass ? INK : school.brand);
    chip(card.admissionNo, true, "#FFF4DB", "#7A4B00");

    // The name, under the photo.
    let ny = 43.2;
    for (const l of wrap(pen, card.fullName, 10, true, qx - 2 - 7, 2)) {
      pen.text(l, 7, ny, { size: 10, bold: true, colour: INK });
      ny += 4;
    }
  },
  back: (pen, school, dayPass) => drawBack(pen, school, dayPass, "stripe"),
};
