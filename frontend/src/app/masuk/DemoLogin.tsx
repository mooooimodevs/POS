"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { signInDemo } from "./actions";

const ROLES = [
  { role: "gudang", label: "Gudang", desc: "Cek stok, ajukan bahan, terima barang. Tanpa harga." },
  { role: "purchasing", label: "Purchasing", desc: "Proses permintaan, pilih supplier, isi harga." },
  { role: "manajer", label: "Manajer", desc: "Semua data, termasuk resep dan HPP." },
] as const;

function RoleButton({ role, label, desc }: (typeof ROLES)[number]) {
  const { pending, data } = useFormStatus();
  const mine = pending && data?.get("role") === role;
  return (
    <button type="submit" name="role" value={role} disabled={pending}
      className="group flex w-full items-center justify-between gap-4 rounded-[12px] px-4 py-3 text-left shadow-[inset_0_0_0_1px_var(--color-line-strong)] transition-colors hover:bg-void-2 hover:shadow-[inset_0_0_0_1px_var(--color-primary)] disabled:opacity-60">
      <span>
        <span className="block text-[15px] leading-5 font-semibold text-fg">{label}</span>
        <span className="mt-0.5 block text-[13px] leading-[18px] text-fg-muted">{desc}</span>
      </span>
      <span aria-hidden="true" className="shrink-0 text-[13px] font-medium text-primary-text">{mine ? "Masuk…" : "Masuk"}</span>
    </button>
  );
}

export function DemoLogin() {
  const [state, action] = useActionState(signInDemo, null);
  return (
    <form action={action} className="grid gap-2">
      {ROLES.map((r) => <RoleButton key={r.role} {...r} />)}
      {state?.error && <p role="alert" className="ar-alert" data-tone="error">{state.error}</p>}
    </form>
  );
}
