import { STATUS_LABEL, type PrStatus } from "@/lib/types";

const TONE: Record<PrStatus, string> = {
  diajukan: "warn",
  diproses: "info",
  dipesan: "info",
  dikirim: "info",
  sebagian: "info",
  selesai: "ok",
  dibatalkan: "mute",
};

export function StatusBadge({ status }: { status: PrStatus }) {
  return <span className="ar-badge" data-tone={TONE[status]}>{STATUS_LABEL[status]}</span>;
}
