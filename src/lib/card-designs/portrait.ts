import { drawBack } from "./back";
import { bandColour, fit, GOLD, INK, MUTED, photoOrInitials, WHITE, wrap, type Design } from "./pen";

// 2. Portrait: held upright like a staff badge (54 x 85.6 mm). The school's name across the top,
// a large photo, the name big, the class as a gold tab, and the QR at the bottom.
export const portrait: Design = {
  id: "portrait",
  name: "Portrait",
  about: "Held upright like a staff badge: a large photo, the name big and the class on a gold tab. Prints 9 to an A4 sheet.",
  portrait: true,
  front(pen, card, school) {
    const W = pen.width;
    const H = pen.height;
    const brand = bandColour(school, !!card.dayPass);
    pen.rect(0, 0, W, H, { fill: WHITE, role: "decor" });
    pen.rect(0, 0, W, 29, { fill: brand, role: "decor" });

    // The school: logo and name, centred.
    const logo = school.hasLogo ? 6 : 0;
    const gap = logo ? 1.8 : 0;
    const names = wrap(pen, school.name, 8, true, W - 6 - logo - gap, 2);
    const nameWidth = Math.max(...names.map((l) => pen.measure(l, 8, true)));
    const startX = (W - (logo + gap + nameWidth)) / 2;
    if (logo) {
      pen.rect(startX, 3.4, logo, logo, { fill: WHITE, radius: 1.2 });
      pen.image("logo", startX + 0.5, 3.9, logo - 1, logo - 1);
    }
    const nameTop = names.length === 1 ? 7.5 : 5.9;
    names.forEach((l, i) => pen.text(l, startX + logo + gap, nameTop + i * 3.3, { size: 8, bold: true, colour: WHITE }));

    if (card.dayPass) pen.text(fit(pen, card.dayPass, 6.5, true, W - 6), W / 2, 12.6, { size: 6.5, bold: true, colour: WHITE, align: "center" });

    // The photo, with a white frame.
    const pw = 20;
    const ph = 25;
    const px = (W - pw) / 2;
    pen.rect(px - 1, 13.6, pw + 2, ph + 2, { fill: WHITE, radius: 2.4 });
    photoOrInitials(pen, card, school, px, 14.6, pw, ph, { radius: 1.8 });

    // Name (two lines at most) and the class tab.
    let y = 44.6;
    for (const l of wrap(pen, card.fullName, 10, true, W - 6, 2)) {
      pen.text(l, W / 2, y, { size: 10, bold: true, colour: INK, align: "center" });
      y += 4;
    }
    if (card.classLabel) {
      const label = fit(pen, card.classLabel, 7.5, true, W - 14);
      const tw = pen.measure(label, 7.5, true) + 5;
      pen.rect((W - tw) / 2, y - 2.2, tw, 4.6, { fill: GOLD, radius: 2.3 });
      pen.text(label, W / 2, y + 0.9, { size: 7.5, bold: true, colour: INK, align: "center" });
    }

    const qr = 22;
    pen.qr(card.token, (W - qr) / 2, H - 6.2 - qr, qr);
    pen.text(fit(pen, card.admissionNo, 6.5, false, W - 6), W / 2, H - 2.9, { size: 6.5, colour: MUTED, align: "center" });
  },
  back: (pen, school, dayPass) => drawBack(pen, school, dayPass, "bar"),
};
