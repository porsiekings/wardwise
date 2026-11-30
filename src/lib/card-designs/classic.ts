import { drawBack } from "./back";
import { bandColour, fit, GOLD, houseBands, INK, MUTED, photoOrInitials, WHITE, wrap, type Design } from "./pen";

// 1. Classic band: today's card made finer. A school-colour band with the logo in a white circle,
// the name and motto, a gold line, the photo, the child's details, the QR, and the house colours
// along the bottom.
export const classic: Design = {
  id: "classic",
  name: "Classic band",
  about: "A school-colour band with the logo and motto, a gold line, and the house colours along the bottom.",
  portrait: false,
  front(pen, card, school) {
    const W = pen.width;
    const brand = bandColour(school, !!card.dayPass);
    pen.rect(0, 0, W, pen.height, { fill: WHITE, role: "decor" });

    // The band.
    pen.rect(0, 0, W, 15, { fill: brand, role: "decor" });
    let nameX = 4;
    if (school.hasLogo) {
      pen.circle(9.5, 7.5, 5.4, { fill: WHITE });
      pen.image("logo", 6, 4, 7, 7);
      nameX = 17;
    }
    const nameWidth = W - nameX - 4;
    if (school.motto) {
      pen.text(fit(pen, school.name, 10, true, nameWidth), nameX, 7.3, { size: 10, bold: true, colour: WHITE });
      pen.text(fit(pen, school.motto, 6.5, false, nameWidth), nameX, 11.3, { size: 6.5, colour: WHITE });
    } else {
      const lines = wrap(pen, school.name, 10, true, nameWidth, 2);
      const top = lines.length === 1 ? 9 : 6.9;
      lines.forEach((l, i) => pen.text(l, nameX, top + i * 4, { size: 10, bold: true, colour: WHITE }));
    }
    pen.rect(0, 15, W, 0.9, { fill: GOLD, role: "decor" });

    // Photo, details and QR.
    photoOrInitials(pen, card, school, 4, 19.5, 21, 26.25, { radius: 1.6 });

    const qr = 25;
    const qrX = W - 4 - qr;
    pen.qr(card.token, qrX, 20.5, qr);

    const x = 28;
    const width = qrX - 1.5 - x;
    let y = 22.6;
    const label = card.dayPass ? wrap(pen, card.dayPass, 6.5, true, width, 2) : ["Student"];
    for (const l of label) {
      pen.text(l, x, y, { size: 6.5, bold: !!card.dayPass, colour: card.dayPass ? INK : MUTED });
      y += 2.9;
    }
    y += 1.6;
    for (const l of wrap(pen, card.fullName, 9.5, true, width, card.dayPass ? 2 : 3)) {
      pen.text(l, x, y, { size: 9.5, bold: true, colour: INK });
      y += 3.9;
    }
    y += 0.8;
    if (card.classLabel) {
      pen.text(fit(pen, card.classLabel, 8.5, true, width), x, y, { size: 8.5, bold: true, colour: INK });
      y += 3.8;
    }
    pen.text(fit(pen, card.admissionNo, 7.5, false, width), x, y, { size: 7.5, colour: MUTED });

    houseBands(pen, school.houses, 0, pen.height - 2.2, W, 2.2, true);
  },
  back: (pen, school, dayPass) => drawBack(pen, school, dayPass, "bar"),
};
