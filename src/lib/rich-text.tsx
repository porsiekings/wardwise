// Simple, safe formatting for what schools type into the website editor:
//   ## Heading      ### Smaller heading
//   - bullet        1. numbered
//   **bold**        [link text](https://...)   (also mailto: and tel:)
//   A blank line starts a new paragraph.
//
// Everything is turned into React elements, never raw HTML, so nothing a school
// types can ever run as code on the page.
import type { ReactNode } from "react";

const SAFE_LINK = /^(https?:\/\/|mailto:|tel:)/i;

/** **bold** and [text](url) inside a line; everything else is plain text. */
export function inline(text: string, keyPrefix = "i"): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) {
      out.push(<strong key={`${keyPrefix}-${n++}`}>{m[1]}</strong>);
    } else if (SAFE_LINK.test(m[3])) {
      const external = /^https?:/i.test(m[3]);
      out.push(
        <a
          key={`${keyPrefix}-${n++}`}
          href={m[3]}
          className="font-bold underline underline-offset-4"
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {m[2]}
        </a>,
      );
    } else {
      out.push(m[0]); // an unsafe link stays as plain text
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function RichText({ text, className = "" }: { text: string; className?: string }) {
  const blocks = text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  return (
    <div className={`space-y-4 ${className}`}>
      {blocks.map((block, i) => {
        const key = `b${i}`;
        const lines = block.split("\n");
        if (block.startsWith("### ")) {
          return (
            <h3 key={key} className="pt-2 text-heading font-bold">
              {inline(block.slice(4), key)}
            </h3>
          );
        }
        if (block.startsWith("## ")) {
          return (
            <h2 key={key} className="pt-4 text-title font-bold">
              {inline(block.slice(3), key)}
            </h2>
          );
        }
        if (lines.every((l) => /^[-*] /.test(l))) {
          return (
            <ul key={key} className="list-disc space-y-2 pl-6">
              {lines.map((l, j) => (
                <li key={j}>{inline(l.slice(2), `${key}-${j}`)}</li>
              ))}
            </ul>
          );
        }
        if (lines.every((l) => /^\d+[.)] /.test(l))) {
          return (
            <ol key={key} className="list-decimal space-y-2 pl-6">
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\d+[.)] /, ""), `${key}-${j}`)}</li>
              ))}
            </ol>
          );
        }
        return (
          <p key={key}>
            {lines.map((l, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {inline(l, `${key}-${j}`)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

/** The first words of a text, without formatting marks, for previews. */
export function excerpt(text: string, maxLength = 220): string {
  const firstParagraph =
    text
      .replace(/\r\n/g, "\n")
      .split(/\n\s*\n/)
      .map((b) => b.trim())
      .find((b) => b && !b.startsWith("#")) ?? "";
  const plain = firstParagraph
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^[-*] |^\d+[.)] /gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, plain.lastIndexOf(" ", maxLength)).replace(/[,.;:]$/, "")}…`;
}
