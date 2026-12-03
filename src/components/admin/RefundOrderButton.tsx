import { useState } from "react";
import { Loader2, Undo2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type RefundableOrder = {
  id: string;
  status: string;
  total_amount: number;
  service_fee: number;
  insurance_fee?: number | null;
  provider_amount_minor?: number | null;
  payment_provider?: string | null;
  mollie_payment_id?: string | null;
  refund_status?: string | null;
};
export type RefundResult = { orderId: string; amountMinor: number; cancelledTickets: number };
type Mode = "full" | "without_fees";

const cents = (value: unknown) => Math.round(Number(value || 0) * 100);
const euro = (minor: number) => (minor / 100).toFixed(2).replace(".", ",") + " €";

/** Display only: the server recomputes the amount from the stored order. */
export const refundAmounts = (order: RefundableOrder) => {
  const full = order.provider_amount_minor != null ? Number(order.provider_amount_minor) : cents(order.total_amount);
  return { full, withoutFees: full - cents(order.service_fee) - cents(order.insurance_fee) };
};
export const isMollieRefundable = (order: RefundableOrder) =>
  order.status === "paid" && order.refund_status !== "refunded" && !!order.mollie_payment_id && (order.payment_provider ?? "mollie") === "mollie";

type Props = {
  order: RefundableOrder;
  /** A previous attempt whose outcome is still unclear. */
  unresolved: boolean;
  validTickets: number;
  usedTickets: number;
  onRefunded: (result: RefundResult) => void;
  onUnresolved: (orderId: string) => void;
  /** The open attempt ended without a refund; a new one may be started. */
  onCleared?: (orderId: string) => void;
};

const RefundOrderButton = ({ order, unresolved, validTickets, usedTickets, onRefunded, onUnresolved, onCleared }: Props) => {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("full");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amounts = refundAmounts(order);
  const hasFees = amounts.withoutFees > 0 && amounts.withoutFees < amounts.full;
  const amount = mode === "full" ? amounts.full : amounts.withoutFees;

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("refund-order", {
        // An open refund is only checked: no amount is sent, so the server cannot start a payout.
        body: unresolved ? { order_id: order.id, check_only: true } : { order_id: order.id, mode, ...(reason.trim() ? { reason: reason.trim() } : {}) },
      });
      if (invokeError) {
        let message = "Erstattung ist gerade nicht möglich.";
        try { message = (await (invokeError as any).context?.json())?.error || message; } catch { /* keep default */ }
        setError(message);
        return;
      }
      if (data?.ok) {
        onRefunded({ orderId: order.id, amountMinor: Number(data.amount_minor), cancelledTickets: Number(data.cancelled_tickets) });
        toast.success(`${euro(Number(data.amount_minor))} erstattet, ${data.cancelled_tickets} Ticket(s) gesperrt`);
        setOpen(false);
        return;
      }
      // Accepted by Mollie but not final yet, or unclear: stays open and is never shown as refunded.
      if (data?.status === "uncertain" || data?.status === "pending") onUnresolved(order.id);
      else if (unresolved && data?.status === "rejected") onCleared?.(order.id);
      setError(data?.message || "Erstattung ist gerade nicht möglich.");
    } catch {
      setError("Erstattung ist gerade nicht möglich.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        onClick={(e) => { e.stopPropagation(); setError(null); setOpen(true); }}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wide transition-all hover:scale-[1.03]"
        style={unresolved
          ? { background: "hsl(45 80% 55% / 0.12)", color: "hsl(45 80% 60%)", border: "1px solid hsl(45 80% 55% / 0.25)" }
          : { background: "hsl(0 70% 55% / 0.12)", color: "hsl(0 70% 65%)", border: "1px solid hsl(0 70% 55% / 0.2)" }}
        title={unresolved ? "Erstattung noch nicht bestätigt – Stand prüfen" : "Zahlung über Mollie zurückgeben"}
      >
        {unresolved ? <AlertTriangle className="w-3 h-3" /> : <Undo2 className="w-3 h-3" />}
        {unresolved ? "Erstattung prüfen" : "Erstatten"}
      </button>
      <Dialog open={open} onOpenChange={(next) => { if (!busy) setOpen(next); }}>
        <DialogContent
          onClick={(e) => e.stopPropagation()}
          className="max-w-md border-0 text-white"
          style={{ background: "hsl(220 50% 8%)", border: "1px solid hsl(0 0% 100% / 0.1)" }}
        >
          <DialogHeader>
            <DialogTitle className="text-white">{unresolved ? "Erstattung erneut prüfen" : "Bestellung erstatten"}</DialogTitle>
            <DialogDescription style={{ color: "hsl(0 0% 100% / 0.55)" }}>
              {unresolved
                ? "Die Erstattung ist noch nicht endgültig bestätigt. Beim Prüfen wird nur der Stand bei Mollie abgefragt, es wird nichts ausgezahlt."
                : "Das Geld geht über Mollie auf das Zahlungsmittel des Kunden zurück. Das lässt sich nicht rückgängig machen."}
            </DialogDescription>
          </DialogHeader>

          {!unresolved && (
            <div className="space-y-2">
              {([["full", "Voller Betrag", amounts.full], ...(hasFees ? [["without_fees", "Ohne Gebühren (nur Ticketpreis)", amounts.withoutFees]] : [])] as [Mode, string, number][]).map(([value, label, minor]) => (
                <label key={value} className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 cursor-pointer text-sm"
                  style={{ background: mode === value ? "hsl(270 70% 55% / 0.14)" : "hsl(0 0% 100% / 0.03)", border: `1px solid ${mode === value ? "hsl(270 70% 55% / 0.5)" : "hsl(0 0% 100% / 0.08)"}` }}>
                  <span className="flex items-center gap-2">
                    <input type="radio" name={`refund-mode-${order.id}`} checked={mode === value} onChange={() => setMode(value)} disabled={busy} />
                    {label}
                  </span>
                  <span className="font-bold">{euro(minor)}</span>
                </label>
              ))}
              <label className="block text-xs pt-1" style={{ color: "hsl(0 0% 100% / 0.5)" }}>
                Grund (intern, optional)
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value.slice(0, 300))}
                  disabled={busy}
                  rows={2}
                  className="mt-1 w-full rounded-lg px-3 py-2 text-sm text-white outline-none"
                  style={{ background: "hsl(0 0% 100% / 0.04)", border: "1px solid hsl(0 0% 100% / 0.1)" }}
                />
              </label>
            </div>
          )}

          <ul className="text-xs space-y-1" style={{ color: "hsl(0 0% 100% / 0.6)" }}>
            <li>• {validTickets} gültige(s) Ticket(s) werden gesperrt, sobald Mollie die Erstattung endgültig bestätigt.</li>
            {usedTickets > 0 && <li style={{ color: "hsl(45 80% 60%)" }}>• {usedTickets} Ticket(s) wurden bereits am Einlass benutzt.</li>}
            <li>• Erst dann wird die Erstattung in der Bestellung vermerkt.</li>
          </ul>

          {error && (
            <p role="alert" className="text-xs rounded-lg px-3 py-2" style={{ background: "hsl(0 70% 55% / 0.12)", color: "hsl(0 70% 70%)" }}>{error}</p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button onClick={() => setOpen(false)} disabled={busy} className="px-3 py-2 rounded-lg text-xs font-bold disabled:opacity-50" style={{ background: "hsl(0 0% 100% / 0.06)", color: "hsl(0 0% 100% / 0.7)" }}>
              Abbrechen
            </button>
            <button onClick={submit} disabled={busy} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold disabled:opacity-50" style={{ background: "hsl(0 70% 50%)", color: "white" }}>
              {busy && <Loader2 className="w-3 h-3 animate-spin" />}
              {unresolved ? "Erneut prüfen" : `${euro(amount)} jetzt erstatten`}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default RefundOrderButton;
