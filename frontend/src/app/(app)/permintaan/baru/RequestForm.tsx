"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/app/ActionForm";
import { qty } from "@/lib/format";
import { createRequest } from "../actions";

export type ItemOption = {
  id: string;
  nama: string;
  satuan_dasar: string;
  units: { satuan: string; faktor: number }[];
  di_gudang: number;
  proyeksi: number;
  minimum: number;
  saran: number;
};

type Line = { key: number; itemId: string; satuan: string; qty: string };

/** Pick the largest unit that the suggestion fills at least once, rounded up. */
function suggestLine(item: ItemOption): { satuan: string; qty: string } {
  if (item.saran <= 0) return { satuan: item.satuan_dasar, qty: "" };
  const unit = [...item.units].sort((a, b) => b.faktor - a.faktor).find((u) => item.saran >= u.faktor) ?? item.units[0]!;
  return { satuan: unit.satuan, qty: String(Math.ceil((item.saran / unit.faktor) * 100) / 100) };
}

export function RequestForm({ items, initial }: { items: ItemOption[]; initial: string[] }) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const [state, action] = useActionState(createRequest, null);
  const [nextKey, setNextKey] = useState(initial.length + 1);
  const [lines, setLines] = useState<Line[]>(() => {
    const start = initial.map((id, i) => {
      const it = byId.get(id);
      return it ? { key: i, itemId: id, ...suggestLine(it) } : null;
    }).filter((l): l is Line => l !== null);
    return start.length ? start : [{ key: 0, itemId: "", satuan: "", qty: "" }];
  });

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const add = () => {
    setLines((ls) => [...ls, { key: nextKey, itemId: "", satuan: "", qty: "" }]);
    setNextKey((k) => k + 1);
  };
  const remove = (key: number) => setLines((ls) => (ls.length > 1 ? ls.filter((l) => l.key !== key) : ls));

  return (
    <form action={action} className="grid gap-6">
      <div className="grid gap-3">
        {lines.map((l, idx) => {
          const it = byId.get(l.itemId);
          return (
            <fieldset key={l.key} className="ar-card grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
              <legend className="sr-only">Bahan {idx + 1}</legend>
              <label className="ar-field">Bahan
                <select className="ar-input" name="item_id" value={l.itemId} required
                  onChange={(e) => {
                    const next = byId.get(e.target.value);
                    update(l.key, next ? { itemId: next.id, ...suggestLine(next) } : { itemId: "", satuan: "", qty: "" });
                  }}>
                  <option value="">Pilih bahan</option>
                  {items.map((i) => <option key={i.id} value={i.id}>{i.nama}</option>)}
                </select>
              </label>
              <label className="ar-field">Jumlah
                <input className="ar-input" name="qty" type="number" step="any" min="0" inputMode="decimal" required
                  value={l.qty} onChange={(e) => update(l.key, { qty: e.target.value })} />
              </label>
              <label className="ar-field">Satuan
                {/* Never disabled: disabled fields drop out of FormData and shift the per-line arrays. */}
                <select className="ar-input" name="satuan" value={l.satuan} onChange={(e) => update(l.key, { satuan: e.target.value })}>
                  {!it && <option value="">—</option>}
                  {(it?.units ?? []).map((u) => <option key={u.satuan} value={u.satuan}>{u.satuan}</option>)}
                </select>
              </label>
              <button type="button" className="lv-btn lv-btn-ghost ar-btn-sm" onClick={() => remove(l.key)} disabled={lines.length === 1}
                aria-label={`Hapus baris ${idx + 1}`}>Hapus</button>
              {it && (
                <p className="ar-muted text-[13px] leading-5 sm:col-span-4">
                  Di gudang {qty(it.di_gudang, it.satuan_dasar)} · proyeksi {qty(it.proyeksi, it.satuan_dasar)} · minimum {qty(it.minimum, it.satuan_dasar)}
                  {it.saran > 0 ? ` · saran ${qty(it.saran, it.satuan_dasar)}` : " · stok cukup"}
                </p>
              )}
            </fieldset>
          );
        })}
        <div><button type="button" className="lv-btn lv-btn-ghost" onClick={add}>Tambah bahan</button></div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="ar-field">Dibutuhkan tanggal
          <input className="ar-input" name="tgl_butuh" type="date" />
        </label>
        <label className="ar-field">Catatan untuk purchasing
          <input className="ar-input" name="catatan" placeholder="Opsional" />
        </label>
      </div>

      {state?.error && <p role="alert" className="ar-alert" data-tone="error">{state.error}</p>}
      <div><SubmitButton label="Ajukan ke purchasing" pendingLabel="Mengirim…" /></div>
    </form>
  );
}
