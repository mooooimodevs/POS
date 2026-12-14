"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/lib/actions";

type Props = {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  submitLabel: string;
  pendingLabel?: string;
  variant?: "primary" | "ghost" | "danger";
  size?: "md" | "sm";
  className?: string;
  /** Clear inputs after a successful submit (create forms). */
  resetOnOk?: boolean;
  fullWidth?: boolean;
};

export function SubmitButton({ label, pendingLabel, variant = "primary", size = "md", name, value, fullWidth }: {
  label: string; pendingLabel?: string; variant?: Props["variant"]; size?: Props["size"]; name?: string; value?: string; fullWidth?: boolean;
}) {
  const { pending } = useFormStatus();
  const cls = variant === "danger" ? "ar-btn-danger" : variant === "ghost" ? "lv-btn-ghost" : "lv-btn-primary";
  return (
    <button type="submit" name={name} value={value} disabled={pending} aria-disabled={pending}
      className={`lv-btn ${cls} ${size === "sm" ? "ar-btn-sm" : ""} ${fullWidth ? "w-full" : ""}`}>
      {pending ? pendingLabel ?? "Menyimpan…" : label}
    </button>
  );
}

export function ActionForm({ action, children, submitLabel, pendingLabel, variant, size, className, resetOnOk, fullWidth }: Props) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnOk && state?.ok) ref.current?.reset();
  }, [state, resetOnOk]);

  return (
    <form ref={ref} action={formAction} className={className ?? "grid gap-4"}>
      {children}
      {state?.error && <p role="alert" className="ar-alert" data-tone="error">{state.error}</p>}
      {state?.ok && <p role="status" className="ar-alert" data-tone="ok">{state.ok}</p>}
      <div><SubmitButton label={submitLabel} pendingLabel={pendingLabel} variant={variant} size={size} fullWidth={fullWidth} /></div>
    </form>
  );
}
