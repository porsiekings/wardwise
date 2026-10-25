"use client";

import Link from "next/link";
import { useId, useState, useSyncExternalStore } from "react";
import { cardClass, errorClass, hintClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import {
  parseCsv,
  problemsToCsv,
  rowsFromSheet,
  TEMPLATE_COLUMNS,
  TEMPLATE_EXAMPLE,
  type Cell,
  type ImportProblem,
  type ImportRow,
} from "@/lib/student-import";
import { importStudents } from "../actions";

const noChanges = () => () => {};

type Step =
  | { kind: "idle" }
  | { kind: "busy"; message: string }
  | { kind: "problems"; fileName: string; problems: ImportProblem[] }
  | { kind: "ready"; fileName: string; rows: ImportRow[] }
  | { kind: "done"; students: number; newGuardians: number };

const SHOWN = 30;

/** Template, then check, then import: nothing is saved until every row is right (FR-3.4). */
export function ImportFlow() {
  const id = useId();
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const ready = useSyncExternalStore(noChanges, () => true, () => false);

  async function downloadTemplate() {
    const { default: writeXlsxFile } = await import("write-excel-file/browser");
    await writeXlsxFile([
      TEMPLATE_COLUMNS.map((value) => ({ value, fontWeight: "bold" as const })),
      TEMPLATE_EXAMPLE.map((value) => value),
    ]).toFile("wardwise-students-template.xlsx");
  }

  async function read(file: File): Promise<Cell[][]> {
    if (/\.csv$/i.test(file.name) || file.type === "text/csv") return parseCsv(await file.text());
    const { readSheet } = await import("read-excel-file/browser");
    return (await readSheet(file)) as unknown as Cell[][];
  }

  async function check(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (file.size > 5 * 1024 * 1024) {
      setError("That file is too big. Save it with only the students and parents, then try again.");
      return;
    }
    setStep({ kind: "busy", message: `Reading ${file.name}…` });
    try {
      const { rows, problem } = rowsFromSheet(await read(file));
      if (problem) {
        setStep({ kind: "idle" });
        setError(problem);
        return;
      }
      setStep({ kind: "busy", message: `Checking ${rows.length} rows…` });
      const result = await importStudents(rows, file.name, false);
      if (result.error) {
        setStep({ kind: "idle" });
        setError(result.error);
      } else if (result.problems) {
        setStep({ kind: "problems", fileName: file.name, problems: result.problems });
      } else {
        setStep({ kind: "ready", fileName: file.name, rows });
      }
    } catch {
      setStep({ kind: "idle" });
      setError("That file couldn't be read. Save it as Excel (.xlsx) or CSV and try again.");
    }
  }

  async function save(rows: ImportRow[], fileName: string) {
    setError(null);
    setStep({ kind: "busy", message: `Importing ${rows.length} students…` });
    const result = await importStudents(rows, fileName, true);
    if (result.error) {
      setStep({ kind: "ready", fileName, rows });
      setError(result.error);
    } else if (result.problems) {
      setStep({ kind: "problems", fileName, problems: result.problems });
    } else {
      setStep({ kind: "done", students: result.students ?? 0, newGuardians: result.newGuardians ?? 0 });
    }
  }

  if (step.kind === "done") {
    return (
      <div role="status" className="mt-6 rounded-[12px] border-2 border-success bg-success-tint p-6 text-success-ink">
        <p className="text-heading font-bold">
          {step.students === 1 ? "1 student imported" : `${step.students} students imported`}
        </p>
        <p className="mt-1 text-body">
          {step.newGuardians === 1 ? "1 new parent was added" : `${step.newGuardians} new parents were added`}. Brothers
          and sisters share one parent record when the phone number is the same.
        </p>
        <Link href="/students" className={`${primaryButtonClass} mt-4 sm:w-auto`}>
          See the students
        </Link>
      </div>
    );
  }

  const busy = step.kind === "busy";
  return (
    <div className="mt-6 space-y-6">
      <section className={cardClass}>
        <h2 className="text-heading font-bold">1. Get the template</h2>
        <p className="mt-1 text-body text-ink-muted">
          One row per student, with up to two parents on the same row. Classes are written like JSS 1A; dates like
          02/03/2014.
        </p>
        <button type="button" onClick={downloadTemplate} disabled={!ready} className={`${secondaryButtonClass} mt-3 sm:w-auto`}>
          Download the Excel template
        </button>
      </section>

      <section className={cardClass}>
        <h2 className="text-heading font-bold">2. Choose your filled-in file</h2>
        <p className="mt-1 text-body text-ink-muted">
          Wardwise checks every row first. Nothing is saved until every row is right.
        </p>
        <div className="mt-3">
          <label htmlFor={id} className={`${primaryButtonClass} cursor-pointer sm:w-auto ${busy ? "opacity-60" : ""}`}>
            {busy ? step.message : "Choose a file"}
          </label>
          <input
            id={id}
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="sr-only"
            disabled={busy || !ready}
            onChange={(e) => {
              void check(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <span className={hintClass}>Excel (.xlsx) or CSV, up to 2,000 students.</span>
          {busy && (
            <p role="status" className="sr-only">
              {step.message}
            </p>
          )}
          {error && (
            <p role="alert" className={errorClass}>
              {error}
            </p>
          )}
        </div>
      </section>

      {step.kind === "problems" && <Problems fileName={step.fileName} problems={step.problems} />}

      {step.kind === "ready" && (
        <section role="status" className="rounded-[12px] border-2 border-success bg-success-tint p-6 text-success-ink">
          <h2 className="text-heading font-bold">
            3. All {step.rows.length === 1 ? "1 row looks" : `${step.rows.length} rows look`} right
          </h2>
          <p className="mt-1 text-body">
            Import them now. If anything goes wrong, nothing is saved and you can try again.
          </p>
          <button
            type="button"
            onClick={() => save(step.rows, step.fileName)}
            className={`${primaryButtonClass} mt-4 sm:w-auto`}
          >
            Import {step.rows.length === 1 ? "1 student" : `${step.rows.length} students`}
          </button>
        </section>
      )}
    </div>
  );
}

function Problems({ fileName, problems }: { fileName: string; problems: ImportProblem[] }) {
  const href = `data:text/csv;charset=utf-8,${encodeURIComponent("﻿" + problemsToCsv(problems))}`;
  return (
    <section role="alert" className="rounded-[12px] border-2 border-danger bg-danger-tint p-6 text-danger-ink">
      <h2 className="text-heading font-bold">
        {problems.length === 1 ? "1 thing to fix" : `${problems.length} things to fix`} in {fileName}
      </h2>
      <p className="mt-1 text-body">Nothing was saved. Fix these in your file, save it, and choose it again.</p>
      <ul className="mt-3 space-y-1 text-body">
        {problems.slice(0, SHOWN).map((p, i) => (
          <li key={i}>
            {p.row ? <strong>Row {p.row}: </strong> : null}
            {p.message}
          </li>
        ))}
      </ul>
      {problems.length > SHOWN && <p className="mt-2 text-body">…and {problems.length - SHOWN} more.</p>}
      <a
        href={href}
        download={`problems-${fileName.replace(/\.[^.]+$/, "")}.csv`}
        className={`${secondaryButtonClass} mt-4 sm:w-auto`}
      >
        Download the list of problems
      </a>
    </section>
  );
}
