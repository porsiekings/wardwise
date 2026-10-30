import { qrMatrix } from "@/lib/qr";
import { initials } from "@/lib/students";

// A picture of what a printed card looks like (not a real card: the QR here says "Sample card").

function SampleQr() {
  const m = qrMatrix("Sample card");
  const cells: React.ReactNode[] = [];
  for (let y = 0; y < m.size; y++) {
    for (let x = 0; x < m.size; x++) {
      if (m.isDark(x, y)) cells.push(<rect key={`${x}-${y}`} x={x + 2} y={y + 2} width={1.02} height={1.02} />);
    }
  }
  return (
    <svg viewBox={`0 0 ${m.size + 4} ${m.size + 4}`} className="h-full w-full bg-white" aria-hidden>
      <g fill="#13202f">{cells}</g>
    </svg>
  );
}

export function CardPreview({
  schoolName,
  student,
  caption = "What a card looks like. The back says where to return it if found.",
}: {
  schoolName: string;
  student?: { name: string; classLabel: string | null; admissionNo: string };
  caption?: string | null;
}) {
  return (
    <figure className="m-0">
      <div className="mx-auto aspect-[85.6/54] w-full max-w-[340px] overflow-hidden rounded-[16px] bg-white shadow-lift motion-safe:-rotate-1">
        <div className="on-brand flex h-[24%] items-center bg-brand px-[5%] font-display text-[clamp(11px,3.4vw,15px)] text-on-brand">
          {schoolName}
        </div>
        <div className="grid h-[76%] grid-cols-[26%_1fr_36%] items-center gap-[4%] px-[5%]">
          <div className="grid aspect-[4/5] place-items-center rounded-[6px] border border-line bg-brand-tint font-display text-[clamp(14px,4vw,20px)] text-ink">
            {student ? initials(student.name) : "AB"}
          </div>
          <div className="min-w-0 text-[clamp(10px,3vw,13px)] leading-snug">
            <span className="block text-ink-muted">Student</span>
            <b className="block [overflow-wrap:anywhere]">{student?.name ?? "Student's name"}</b>
            <b className="block">{student ? (student.classLabel ?? "") : "JSS 1A"}</b>
            <span className="block text-ink-muted">{student?.admissionNo ?? "SAM/0001"}</span>
          </div>
          <div className="aspect-square">
            <SampleQr />
          </div>
        </div>
      </div>
      {caption && <figcaption className="mt-3 text-caption text-ink-muted">{caption}</figcaption>}
    </figure>
  );
}
