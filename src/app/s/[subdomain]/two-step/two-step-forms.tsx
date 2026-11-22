"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { Field } from "@/components/field";
import {
  errorClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  textButtonClass,
} from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import {
  finishSetup,
  startSetup,
  redeemBackupCode,
  verifyCode,
  type SetupStart,
  type TwoStepState,
} from "./actions";

const codeInputClass = `${inputClass} text-center font-mono text-title tracking-[0.4em]`;

function SixDigitCode({ error }: { error?: string }) {
  return (
    <Field label="6-digit code" error={error}>
      <input
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]*"
        maxLength={7}
        required
        className={codeInputClass}
      />
    </Field>
  );
}

function Problem({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <p role="alert" className={errorClass}>
      {text}
    </p>
  );
}

/** At each sign-in: today's code, or a backup code for a lost phone. */
export function VerifyTwoStep({ subdomain, next }: { subdomain: string; next?: string }) {
  const [state, action, pending] = useActionState<TwoStepState, FormData>(verifyCode.bind(null, subdomain), {});
  const [backup, backupAction, backupPending] = useActionState<TwoStepState, FormData>(redeemBackupCode, {});
  useGoTo(state);
  useGoTo(backup);

  return (
    <>
      <form action={action} className="mt-6 space-y-4">
        {next && <input type="hidden" name="next" value={next} />}
        <SixDigitCode error={state.fields?.code} />
        <Problem text={state.error} />
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Checking…" : "Sign in"}
        </button>
      </form>
      <details className="mt-6 border-t border-line pt-4">
        <summary className="cursor-pointer text-body font-bold">Lost your phone?</summary>
        <form action={backupAction} className="mt-4 space-y-4">
          <p className="text-body text-ink-muted">
            Use one of the backup codes you saved when you set up two-step. Each works once. You&apos;ll then set
            up two-step on your new phone.
          </p>
          <Field label="Backup code" hint="For example ABCD-2345" error={backup.fields?.backup}>
            <input name="backup" autoComplete="off" autoCapitalize="characters" required className={inputClass} />
          </Field>
          <Problem text={backup.error} />
          <button type="submit" disabled={backupPending} className={secondaryButtonClass}>
            {backupPending ? "Checking…" : "Use backup code"}
          </button>
          <p className="text-caption text-ink-muted">
            No backup codes either? A proprietor can reset a school admin&apos;s two-step from People, and
            Wardwise can reset a proprietor&apos;s.
          </p>
        </form>
      </details>
    </>
  );
}

/** The first time: install an app, scan the QR code, type the first code, save backup codes. */
export function SetUpTwoStep({ next = "/home", alreadyOn = false }: { next?: string; alreadyOn?: boolean }) {
  const [start, setStart] = useState<SetupStart | null>(null);
  const [starting, startTransition] = useTransition();
  const router = useRouter();
  // The sign-in has passed two-step (the page refreshes once a code is accepted). Straight
  // after setting up, the backup codes stay on screen; otherwise carry on to where they were going.
  const carryOn = alreadyOn && !start?.factorId;
  useEffect(() => {
    if (carryOn) router.replace(next);
  }, [carryOn, next, router]);

  if (carryOn) {
    return (
      <p role="status" className="mt-6 text-body text-ink-muted">
        Signing you in…{" "}
        <a href={next} className="font-bold text-ink underline">
          Continue
        </a>
      </p>
    );
  }

  if (!start?.factorId) {
    return (
      <div className="mt-6 space-y-4">
        <ol className="list-decimal space-y-2 pl-5 text-body">
          <li>
            On your phone, install a free authenticator app from the Play Store, for example{" "}
            <b>Google Authenticator</b> or <b>Microsoft Authenticator</b>.
          </li>
          <li>Then tap the button below to show your QR code.</li>
        </ol>
        <Problem text={start?.error} />
        <button
          type="button"
          disabled={starting}
          onClick={() => startTransition(async () => setStart(await startSetup()))}
          className={primaryButtonClass}
        >
          {starting ? "Getting your code…" : "Show my QR code"}
        </button>
      </div>
    );
  }
  return <ScanAndConfirm start={start as Required<SetupStart>} next={next} />;
}

function ScanAndConfirm({ start, next }: { start: Required<SetupStart>; next: string }) {
  const [state, action, pending] = useActionState<TwoStepState, FormData>(finishSetup.bind(null, start.factorId), {});
  if (state.codes) return <BackupCodes codes={state.codes} done={next} />;

  return (
    <form action={action} className="mt-6 space-y-5">
      <div>
        <p className="text-body font-bold">In the app, tap + and scan this code</p>
        {/* The QR code is made by Supabase Auth as a small SVG; next/image adds nothing here. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={start.qr}
          alt="QR code for your authenticator app"
          width={192}
          height={192}
          className="mx-auto mt-3 size-48 rounded-[12px] bg-white p-2"
        />
        <details className="mt-3">
          <summary className="cursor-pointer text-caption font-bold">Can&apos;t scan? Type a key instead</summary>
          <p className="mt-2 break-all font-mono text-body font-bold" data-testid="two-step-secret">
            {start.secret}
          </p>
        </details>
      </div>
      <SixDigitCode error={state.fields?.code} />
      <Problem text={state.error} />
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Checking…" : "Turn on two-step"}
      </button>
    </form>
  );
}

/** Shown once: 10 single-use codes for a lost phone. */
export function BackupCodes({ codes, done = "/home" }: { codes: string[]; done?: string }) {
  return (
    <div role="status" className="mt-6 space-y-4">
      <p className="text-body font-bold text-success-ink">Two-step is on.</p>
      <p className="text-body">
        If you ever lose your phone, these backup codes let you in. Each works once. Write them down or print
        them, and keep them somewhere safe. They won&apos;t be shown again.
      </p>
      <ul aria-label="Backup codes" className="grid grid-cols-2 gap-2 rounded-[12px] bg-surface-sunk p-4">
        {codes.map((c) => (
          <li key={c} className="text-center font-mono text-body font-bold tracking-wider">
            {c}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => window.print()} className={textButtonClass}>
          Print the codes
        </button>
      </div>
      <a href={done} className={primaryButtonClass}>
        I&apos;ve saved my codes
      </a>
    </div>
  );
}
