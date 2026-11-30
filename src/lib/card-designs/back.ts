import { formatPhone } from "../login-id";
import { bandColour, GOLD, houseBands, INK, MUTED, WHITE, wrap, type FaceSchool, type Pen } from "./pen";

// The back of every design: where to return the card if found. The look follows the front:
// a bar along the top, the school colour all over (Crest), or house stripes down the side.

export function drawBack(pen: Pen, school: FaceSchool, dayPass: boolean, look: "bar" | "dark" | "stripe") {
  const W = pen.width;
  const H = pen.height;
  const brand = bandColour(school, dayPass);
  const dark = look === "dark";
  const ink = dark ? WHITE : INK;
  const muted = dark ? WHITE : MUTED;

  if (dark) {
    pen.rect(0, 0, W, H, { fill: brand, role: "decor" });
    pen.pattern(0, 0, W, H, { colour: WHITE, opacity: 0.05 });
    pen.rect(0, 0, W, 3, { fill: GOLD, role: "decor" });
  } else {
    pen.rect(0, 0, W, H, { fill: WHITE, role: "decor" });
    if (look === "stripe") houseBands(pen, school.houses, 0, 0, 3.2, H, false);
    else pen.rect(0, 0, W, 3, { fill: brand, role: "decor" });
  }

  const left = look === "stripe" ? 3.2 : 0;
  const mid = left + (W - left) / 2;
  const width = W - left - 10;
  const centre = (text: string, y: number, size: number, bold: boolean, colour: string) =>
    pen.text(text, mid, y, { size, bold, colour, align: "center" });

  // Lines of the middle block, as [text, size, bold, colour, gap below in mm].
  const block: [string, number, boolean, string, number][] = [["If found, please return to", 7, false, muted, 4.6]];
  const names = wrap(pen, school.name, 10.5, true, width, 2);
  names.forEach((l, i) => block.push([l, 10.5, true, ink, i === names.length - 1 ? 4.6 : 4.4]));
  if (school.address) for (const l of wrap(pen, school.address, 7.5, false, width, 2)) block.push([l, 7.5, false, ink, 3.7]);
  if (school.phone) block.push([pen.clean(formatPhone(school.phone)), 9, true, ink, 0]);

  // The footer, from the bottom up: how to use the card, then the school year.
  const footer = W < 60 ? ["Show this card at the", "gate every day."] : ["Show this card at the gate every day."];
  if (school.yearName) footer.unshift(pen.clean(`School year ${school.yearName}`));
  const footerTop = H - 3.2 - (footer.length - 1) * 2.9 - 2.6;
  footer.forEach((line, i) => centre(line, H - 3.2 - (footer.length - 1 - i) * 2.9, 6.5, false, muted));

  // The middle block, centred between the top bar and the footer.
  const height = block.slice(0, -1).reduce((sum, b) => sum + b[4], 0);
  let y = 3 + (footerTop - 3 - height) / 2 + 1.2;
  for (const [text, size, bold, colour, gap] of block) {
    centre(text, y, size, bold, colour);
    y += gap;
  }
}
