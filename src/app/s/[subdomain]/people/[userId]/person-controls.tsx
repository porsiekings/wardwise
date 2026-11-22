"use client";

import { useActionState } from "react";
import { ActionButton } from "@/components/action-button";
import { TemporaryPassword } from "@/components/field";
import { cardClass, errorClass, primaryButtonClass, secondaryButtonClass, choiceClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { roleLabel, type Role } from "@/lib/roles";
import { changeRole, newTemporaryPassword, resetTwoStep, setAccountStatus, type FormState } from "../../actions";
import type { Person } from "../people-data";

export function PersonControls({ person, roles, twoStepOn = false }: { person: Person; roles: Role[]; twoStepOn?: boolean }) {
  const [roleState, roleAction, rolePending] = useActionState<FormState, FormData>(
    changeRole.bind(null, person.user_id),
    {},
  );
  useGoTo(roleState);
  const [pwState, pwAction, pwPending] = useActionState<FormState>(newTemporaryPassword.bind(null, person.user_id), {});
  const off = person.status === "disabled";

  return (
    <div className="mt-6 space-y-6">
      {!off && roles.length > 0 && (
        <section className={cardClass}>
          <h2 className="text-heading font-bold">Change their role</h2>
          <form action={roleAction} className="mt-3 space-y-3">
            <fieldset>
              <legend className="sr-only">Role</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {roles.map((r) => (
                  <label
                    key={r}
                    className={choiceClass}
                  >
                    <input
                      type="radio"
                      name="role"
                      value={r}
                      defaultChecked={r === person.role}
                      className="h-5 w-5 accent-[var(--color-brand)]"
                    />
                    {roleLabel[r]}
                  </label>
                ))}
              </div>
            </fieldset>
            {roleState.error && (
              <p role="alert" className={errorClass}>
                {roleState.error}
              </p>
            )}
            <button type="submit" disabled={rolePending} className={primaryButtonClass}>
              {rolePending ? "Saving…" : "Save role"}
            </button>
          </form>
        </section>
      )}

      {!off && (
        <section className={cardClass}>
          <h2 className="text-heading font-bold">Forgotten password</h2>
          <p className="mt-2 text-body text-ink-muted">
            Make a new temporary password. Their old one stops working, and they choose a new one when they sign in.
          </p>
          <div className="mt-3">
            {pwState.temporaryPassword ? (
              <TemporaryPassword password={pwState.temporaryPassword} name={person.full_name} />
            ) : (
              <form action={pwAction}>
                <button type="submit" disabled={pwPending} className={secondaryButtonClass}>
                  {pwPending ? "Making one…" : "Make a temporary password"}
                </button>
                {pwState.error && (
                  <p role="alert" className={errorClass}>
                    {pwState.error}
                  </p>
                )}
              </form>
            )}
          </div>
        </section>
      )}

      {twoStepOn && (
        <section className={cardClass}>
          <h2 className="text-heading font-bold">Reset their two-step sign-in</h2>
          <p className="mt-2 text-body text-ink-muted">
            For a lost phone when they have no backup codes left. Their old phone stops working at once, and
            they set up two-step again the next time they sign in.
          </p>
          <div className="mt-3">
            <ActionButton
              action={resetTwoStep.bind(null, person.user_id)}
              label="Reset two-step"
              pendingLabel="Resetting…"
              className={secondaryButtonClass}
            />
          </div>
        </section>
      )}

      <section className={cardClass}>
        <h2 className="text-heading font-bold">{off ? "Switch their account back on" : "Switch their account off"}</h2>
        <p className="mt-2 text-body text-ink-muted">
          {off
            ? "They'll be able to sign in again with their password."
            : "For someone who has left or lost their phone. It works at once: they're signed out and can't see anything. Nothing is deleted."}
        </p>
        <div className="mt-3">
          <ActionButton
            action={setAccountStatus.bind(null, person.user_id, off ? "active" : "disabled")}
            label={off ? "Switch account on" : "Switch account off"}
            pendingLabel="Saving…"
            className={secondaryButtonClass}
          />
        </div>
      </section>
    </div>
  );
}
