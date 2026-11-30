import { DESIGNS, type DesignId } from "@/lib/card-designs";
import { qrMatrix } from "@/lib/qr";
import { initials } from "@/lib/students";
import "./card-preview.css";

// A picture of what a printed card looks like in each design (not a real card: the QR here says
// "Sample card"). The PDF is drawn separately (src/lib/card-designs); this follows the same layout.

export type PreviewSchool = { name: string; motto: string | null; logoUrl: string | null; houses: string[] };

function SampleQr() {
  const m = qrMatrix("Sample card");
  const cells: React.ReactNode[] = [];
  for (let y = 0; y < m.size; y++) {
    for (let x = 0; x < m.size; x++) {
      if (m.isDark(x, y)) cells.push(<rect key={`${x}-${y}`} x={x + 4} y={y + 4} width={1.02} height={1.02} />);
    }
  }
  return (
    <svg viewBox={`0 0 ${m.size + 8} ${m.size + 8}`} className="block h-full w-full bg-white" aria-hidden>
      <g fill="#13202f">{cells}</g>
    </svg>
  );
}

const bands = (colours: string[], direction: string) =>
  `linear-gradient(${direction}, ${colours.map((c, i) => `${c} ${(i * 100) / colours.length}% ${((i + 1) * 100) / colours.length}%`).join(", ")})`;

export function CardPreview({
  design = "classic",
  school,
  student,
  photoUrl,
  caption = "What a card looks like. The back says where to return it if found.",
  tilt = true,
}: {
  design?: DesignId;
  school: PreviewSchool;
  student?: { name: string; classLabel: string | null; admissionNo: string };
  photoUrl?: string | null;
  caption?: string | null;
  tilt?: boolean;
}) {
  const name = student?.name ?? "Student's name";
  const cls = student ? student.classLabel : "JSS 1A";
  const no = student?.admissionNo ?? "SAM/0001";
  const portrait = DESIGNS[design].portrait;
  const style = { "--houses": bands(school.houses, "90deg"), "--houses-down": bands(school.houses, "180deg") } as React.CSSProperties;

  const photo = (
    <div className="idc-abs idc-photo">
      {photoUrl ? (
        // A short-lived private link, never cached by the optimiser.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl} alt="" />
      ) : (
        <span aria-hidden>{student ? initials(student.name) : "AB"}</span>
      )}
    </div>
  );
  const logo = school.logoUrl ? (
    <span className="idc-logo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={school.logoUrl} alt="" />
    </span>
  ) : null;
  const qr = (
    <div className="idc-abs idc-qr">
      <SampleQr />
    </div>
  );

  let face: React.ReactNode;
  if (design === "portrait") {
    face = (
      <>
        <div className="idc-abs idc-top" />
        <div className="idc-abs idc-head">
          {logo}
          <span className="idc-clamp2">{school.name}</span>
        </div>
        {photo}
        <div className="idc-abs idc-who">
          <b className="idc-name idc-clamp2">{name}</b>
          {cls && <span className="idc-tab">{cls}</span>}
        </div>
        {qr}
        <div className="idc-abs idc-no">{no}</div>
      </>
    );
  } else if (design === "crest") {
    face = (
      <>
        <div className="idc-abs idc-ghost" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {school.logoUrl && <img src={school.logoUrl} alt="" />}
        </div>
        <div className="idc-abs idc-head">
          {logo}
          <div className="min-w-0">
            <b className="idc-one">{school.name}</b>
            {school.motto && <small className="idc-one">{school.motto}</small>}
          </div>
        </div>
        {photo}
        <div className="idc-abs idc-who">
          <b className="idc-name idc-clamp2 block">{name}</b>
          {cls && <span className="idc-cls idc-one block">{cls}</span>}
          <span className="idc-no block">{no}</span>
        </div>
        <div className="idc-abs idc-tile">
          <SampleQr />
        </div>
      </>
    );
  } else if (design === "stripes") {
    face = (
      <>
        <div className="idc-abs idc-stripe" />
        <div className="idc-abs idc-head">
          <div className="min-w-0">
            <b className="idc-one">{school.name}</b>
            {school.motto && <small className="idc-one">{school.motto}</small>}
          </div>
          {logo}
        </div>
        {photo}
        <div className="idc-abs idc-chips">
          {cls && <span className="idc-chip">{cls}</span>}
          <span className="idc-chip idc-gold">{no}</span>
        </div>
        <div className="idc-abs idc-who">
          <b className="idc-name idc-clamp2">{name}</b>
        </div>
        {qr}
      </>
    );
  } else {
    face = (
      <>
        <div className="idc-abs idc-band">
          {logo}
          <div className="min-w-0">
            <b className="idc-one">{school.name}</b>
            {school.motto && <small className="idc-one">{school.motto}</small>}
          </div>
        </div>
        <div className="idc-abs idc-gold" />
        {photo}
        <div className="idc-abs idc-who">
          <span className="idc-lbl block">Student</span>
          <b className="idc-name idc-clamp2">{name}</b>
          {cls && <span className="idc-cls block">{cls}</span>}
          <span className="idc-no block">{no}</span>
        </div>
        {qr}
        <div className="idc-abs idc-foot" />
      </>
    );
  }

  return (
    <figure className="m-0 w-full">
      <div className="idc-frame" data-portrait={portrait} data-design={design}>
        <div className={`idc-card idc-${design} ${tilt ? "idc-tilt" : ""}`} style={style} role="img" aria-label={`ID card in the ${DESIGNS[design].name} design, for ${name}`}>
          {face}
        </div>
      </div>
      {caption && <figcaption className="mt-3 text-caption text-ink-muted">{caption}</figcaption>}
    </figure>
  );
}
