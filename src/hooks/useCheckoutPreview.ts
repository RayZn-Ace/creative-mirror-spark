import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type PricePreview = {
  error?: string;
  coupon_valid?: boolean | null;
  coupon_reason?: string | null;
  coupon_label?: string | null;
  ticket_total?: number;
  discount?: number;
  service_fee?: number;
  insurance_fee?: number;
  total?: number;
};

/** none = Feld leer; unapplied = Text ohne Einlösen; pending/error/invalid/valid gelten nur für den aktuellen Stand. */
export type CouponStatus = "none" | "unapplied" | "pending" | "error" | "invalid" | "valid";

type StoredPreview = { key: string; data: PricePreview };

const PREVIEW_ERROR = "Preis konnte gerade nicht berechnet werden.";

/** Binds a preview to exactly one event, selection, applied code, ticket protection choice and retry. */
export const checkoutPreviewKey = (eventId: string, quantities: Record<string, number>, code: string, insurance: boolean, attempt = 0) =>
  JSON.stringify([eventId, Object.entries(quantities).filter(([, q]) => q > 0).sort(), code, insurance, attempt]);

export function couponStatusFor(codeText: string, applied: boolean, current: PricePreview | null): CouponStatus {
  if (!codeText.trim()) return "none";
  if (!applied) return "unapplied";
  if (!current) return "pending";
  if (current.error || typeof current.coupon_valid !== "boolean") return "error";
  return current.coupon_valid ? "valid" : "invalid";
}

/** Flat shape: the project compiles without strictNullChecks, where boolean-discriminated unions do not narrow. */
export type CouponDecision = { ok: boolean; discountCode: string | null; message: string | null };

/** The only way checkout picks a code: confirmed for the current state, or no code at all. */
export function checkoutCouponDecision(status: CouponStatus, codeText: string, reason?: string | null): CouponDecision {
  switch (status) {
    case "none": return { ok: true, discountCode: null, message: null };
    case "valid": return { ok: true, discountCode: codeText.trim(), message: null };
    case "unapplied": return { ok: false, discountCode: null, message: "Dein Gutscheincode ist noch nicht eingelöst. Tippe auf Einlösen oder entferne den Code." };
    case "pending": return { ok: false, discountCode: null, message: "Dein Gutscheincode wird noch geprüft. Bitte kurz warten." };
    case "error": return { ok: false, discountCode: null, message: "Dein Gutscheincode konnte gerade nicht geprüft werden. Prüfe ihn erneut oder entferne ihn, um ohne Rabatt zu zahlen." };
    case "invalid": return { ok: false, discountCode: null, message: `${reason || "Gutschein nicht gültig."} Entferne den Code, um ohne Rabatt zu zahlen.` };
  }
}

export function useCheckoutPreview({ eventId, quantities, codeText, applied, insurance, debounceMs = 250 }: {
  eventId: string; quantities: Record<string, number>; codeText: string; applied: boolean; insurance: boolean; debounceMs?: number;
}) {
  const [attempt, setAttempt] = useState(0);
  const [stored, setStored] = useState<StoredPreview | null>(null);
  const code = applied ? codeText.trim() : "";
  const key = checkoutPreviewKey(eventId, quantities, code, insurance, attempt);
  const hasItems = Object.values(quantities).some(q => q > 0);
  const needed = hasItems || !!code;

  useEffect(() => {
    if (!needed) { setStored(null); return; }
    const [, entries] = JSON.parse(key) as [string, [string, number][]];
    const items = entries.map(([ticketId, quantity]) => ({ ticketId, quantity }));
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      let data: PricePreview;
      try {
        const res = await supabase.rpc("preview_checkout_total", { p_event: eventId, p_items: items, p_code: code || null, p_insurance: insurance });
        data = res.error || !res.data ? { error: PREVIEW_ERROR } : (res.data as PricePreview);
      } catch {
        data = { error: PREVIEW_ERROR };
      }
      // Each result keeps the key it was requested for, so a late answer never confirms a newer state.
      if (!cancelled) setStored({ key, data });
    }, debounceMs);
    return () => { cancelled = true; window.clearTimeout(timer); };
    // key encodes eventId, selection, code, insurance and attempt
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, needed, debounceMs]);

  const current = needed && stored?.key === key ? stored.data : null;
  const status = couponStatusFor(codeText, applied, current);
  return {
    /** Preview for exactly the current state, or null while it is not known. */
    preview: current,
    /** Last answer (possibly older state) for a dimmed display only. */
    lastPreview: needed ? stored?.data ?? null : null,
    loading: needed && !current,
    couponStatus: status,
    decision: checkoutCouponDecision(status, codeText, current?.coupon_reason),
    retry: () => setAttempt(a => a + 1),
  };
}
