"use client";

import { useActionState, useState, useTransition } from "react";
import { ActionButton } from "@/components/action-button";
import { Field } from "@/components/field";
import { cardClass, inputClass, primaryButtonClass, secondaryButtonClass, textButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { LEVELS } from "@/lib/students";
import { addAllClasses, addClass, removeClass, setClassTeacher, type RecordState } from "../students/actions";
import { FormProblem } from "../students/parts";

type Row = { id: string; label: string; teacherId: string | null; students: number };
type Teacher = { user_id: string; full_name: string };

export function ClassList({ classes, teachers }: { classes: Row[]; teachers: Teacher[] }) {
  return (
    <ul className="mt-4 space-y-3">
      {classes.map((c) => (
        <ClassRow key={c.id} row={c} teachers={teachers} />
      ))}
    </ul>
  );
}

function ClassRow({ row, teachers }: { row: Row; teachers: Teacher[] }) {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const selectId = `teacher-${row.id}`;

  function choose(teacherId: string) {
    setMessage(null);
    start(async () => {
      const result = await setClassTeacher(row.id, teacherId || null);
      setMessage(result.error ? { ok: false, text: result.error } : { ok: true, text: "Class teacher saved." });
    });
  }

  return (
    <li className={`${cardClass} grid gap-3 sm:grid-cols-[1fr_16rem] sm:items-end`}>
      <div>
        <p className="text-heading font-bold">{row.label}</p>
        <p className="text-body text-ink-muted">
          {row.students === 0 ? "No students yet" : row.students === 1 ? "1 student" : `${row.students} students`}
        </p>
      </div>
      <div>
        <label htmlFor={selectId} className="block text-caption text-ink-muted">
          Class teacher for {row.label}
        </label>
        <select
          id={selectId}
          defaultValue={row.teacherId ?? ""}
          disabled={pending}
          onChange={(e) => choose(e.target.value)}
          className={inputClass}
        >
          <option value="">Not chosen yet</option>
          {teachers.map((t) => (
            <option key={t.user_id} value={t.user_id}>
              {t.full_name}
            </option>
          ))}
        </select>
      </div>
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`text-caption font-bold sm:col-span-2 ${message.ok ? "text-success-ink" : "text-danger-ink"}`}
        >
          {message.text}
        </p>
      )}
      {row.students === 0 && (
        <div className="sm:col-span-2">
          <ActionButton
            action={removeClass.bind(null, row.id)}
            label={`Remove ${row.label}`}
            pendingLabel="Removing…"
            className={`${textButtonClass} -ml-2 font-normal`}
          />
        </div>
      )}
    </li>
  );
}

export function AddAllClasses({ yearId }: { yearId: string }) {
  const [state, action, pending] = useActionState<RecordState, FormData>(addAllClasses.bind(null, yearId), {});
  useGoTo(state);
  return (
    <form action={action} className={`${cardClass} mt-4 space-y-4`} noValidate>
      <p className="text-body">No classes yet. Add every level from JSS 1 to SS 3 in one go:</p>
      <FormProblem error={state.error} />
      <Field label="Arms in each level" hint="Separate them with commas, such as A, B or Gold, Blue." error={state.fields?.arms}>
        <input name="arms" defaultValue="A, B" className={inputClass} />
      </Field>
      <button type="submit" disabled={pending} className={`${primaryButtonClass} sm:w-auto`}>
        {pending ? "Adding…" : "Add JSS 1 to SS 3"}
      </button>
    </form>
  );
}

export function AddClassForm({ yearId }: { yearId: string }) {
  const [state, action, pending] = useActionState<RecordState, FormData>(addClass.bind(null, yearId), {});
  useGoTo(state);
  const f = state.fields ?? {};
  return (
    <details className="mt-6">
      <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline underline-offset-4">
        Add one class
      </summary>
      <form action={action} className={`${cardClass} mt-2 space-y-4`} noValidate>
        <FormProblem error={state.error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Level" error={f.level}>
            <select name="level" defaultValue="jss1" className={inputClass}>
              {LEVELS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Arm" hint="Such as C or Gold" error={f.arm}>
            <input name="arm" maxLength={10} className={inputClass} />
          </Field>
        </div>
        <button type="submit" disabled={pending} className={`${secondaryButtonClass} sm:w-auto`}>
          {pending ? "Adding…" : "Add class"}
        </button>
      </form>
    </details>
  );
}
