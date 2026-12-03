// Refund decisions without Deno or network globals, so the same code runs against synthetic
// provider answers and an isolated database in tests.
import { checkMollieRefund, refundMolliePayment, RefundUncertain, type RefundRequest } from '../_shared/mollieRefund.ts';

export type Rpc = (name: string, args: Record<string, unknown>) => PromiseLike<{ data: any; error: { code?: string; message?: string } | null }>;
export interface RefundCommand { orderId: string; actorId: string; checkOnly: boolean; mode?: string; reason?: string | null }
export interface RefundReply { ok: boolean; status: 'refunded' | 'pending' | 'uncertain' | 'rejected'; message?: string; amount_minor?: number; currency?: string; cancelled_tickets?: number }
export interface RefundDeps { rpc: Rpc; key: string | undefined; request?: typeof fetch; log?: (note: string) => void }

/** A started attempt Mollie still does not know after this long was never created there. */
export const NOT_CREATED_AFTER_SECONDS = 900;
const reply = (status: RefundReply['status'], message: string): RefundReply => ({ ok: false, status, message });
const done = (row: any): RefundReply => ({ ok: true, status: 'refunded', amount_minor: Number(row.amount_minor), currency: row.currency, cancelled_tickets: Number(row.cancelled_tickets) });
const UNREACHABLE = 'Mollie hat nicht eindeutig geantwortet. Es wurde nichts doppelt ausgezahlt und kein Ticket gesperrt – bitte „Erstattung prüfen“ drücken.';

export async function runRefund(command: RefundCommand, deps: RefundDeps): Promise<RefundReply> {
  const { rpc, key, request, log = () => {} } = deps;
  let target: RefundRequest;
  let provider: { providerRefundId: string; providerStatus: string };

  if (command.checkOnly) {
    // Check path: reads the database and Mollie, never starts a refund and never sends money.
    const { data: open, error } = await rpc('open_order_refund', { p_order: command.orderId, p_actor: command.actorId });
    if (error) { if (error.code === 'P0001') return reply('rejected', error.message ?? 'Erstattung nicht möglich.'); throw new Error('Refund lookup failed'); }
    if (!open || open.state === 'none') return reply('rejected', 'Für diese Bestellung läuft keine Erstattung. Bitte die Seite neu laden.');
    if (open.state === 'refunded') return done(open);
    target = { paymentId: open.payment_id, orderId: open.order_id, refundId: open.refund_id, amountMinor: Number(open.amount_minor), currency: open.currency };
    let check;
    try { check = await checkMollieRefund({ ...target, providerRefundId: open.provider_refund_id }, key, request); }
    catch (e) { if (!(e instanceof RefundUncertain)) throw e; log('Refund check uncertain'); return reply('uncertain', UNREACHABLE); }
    if (check.outcome === 'mismatch') {
      log('Refund check mismatch');
      return reply('uncertain', 'Die Erstattung bei Mollie passt nicht zu dieser Bestellung. Es wurde nichts geändert – bitte im Mollie-Konto prüfen.');
    }
    if (check.outcome === 'not_found') {
      if (!open.provider_refund_id && Number(open.age_seconds) >= NOT_CREATED_AFTER_SECONDS) {
        const { data: closed, error: failError } = await rpc('fail_order_refund', { p_refund: open.refund_id, p_code: 'not_created' });
        if (!failError && closed === true) return reply('rejected', 'Bei Mollie wurde keine Erstattung angelegt. Es wurde kein Geld zurückgegeben und kein Ticket gesperrt. Du kannst die Erstattung neu starten.');
      }
      return reply('uncertain', 'Bei Mollie ist zu dieser Bestellung noch keine Erstattung zu finden. Es wurde nichts gesperrt – bitte später erneut prüfen.');
    }
    provider = check;
  } else {
    const { data: started, error } = await rpc('start_order_refund', { p_order: command.orderId, p_actor: command.actorId, p_mode: command.mode, p_reason: command.reason ?? null });
    if (error) { if (error.code === 'P0001') return reply('rejected', error.message ?? 'Erstattung nicht möglich.'); throw new Error('Refund start failed'); }
    target = { paymentId: started.payment_id, orderId: started.order_id, refundId: started.refund_id, amountMinor: Number(started.amount_minor), currency: started.currency };
    let outcome;
    try { outcome = await refundMolliePayment(target, key, request); }
    catch (e) { if (!(e instanceof RefundUncertain)) throw e; log('Refund outcome uncertain'); return reply('uncertain', UNREACHABLE); }
    if (outcome.outcome === 'rejected') {
      const { data: closed, error: failError } = await rpc('fail_order_refund', { p_refund: target.refundId, p_code: outcome.code });
      log(`Refund rejected ${outcome.code}`);
      if (failError || closed !== true) return reply('uncertain', 'Mollie hat die Erstattung abgelehnt, der Vermerk dazu fehlt aber noch. Es wurde kein Ticket gesperrt – bitte „Erstattung prüfen“ drücken.');
      return reply('rejected', outcome.code === 'amount_not_available' ? 'Bei Mollie ist für diese Zahlung nicht mehr genug erstattbar (evtl. schon dort erstattet).' : 'Mollie hat die Erstattung abgelehnt. Es wurde kein Geld zurückgegeben und kein Ticket gesperrt.');
    }
    provider = outcome;
  }

  // The database decides from the provider status; it finalises only for 'refunded'.
  const { data: saved, error: saveError } = await rpc('record_order_refund_state', {
    p_refund: target.refundId, p_provider_refund_id: provider.providerRefundId, p_provider_status: provider.providerStatus,
    p_payment_id: target.paymentId, p_amount_minor: target.amountMinor, p_currency: target.currency,
  });
  if (saveError || !saved) {
    log(`Refund state not saved ${saveError?.code ?? ''}`);
    return reply('uncertain', 'Der Stand der Erstattung konnte nicht gespeichert werden. Es wurde nichts doppelt ausgezahlt und kein Ticket gesperrt – bitte „Erstattung prüfen“ drücken.');
  }
  if (saved.state === 'refunded') return done(saved);
  if (saved.state === 'pending') return reply('pending', 'Mollie hat die Erstattung angenommen, aber noch nicht ausgeführt. Die Tickets bleiben bis zur endgültigen Bestätigung gültig – bitte später „Erstattung prüfen“ drücken.');
  if (saved.state === 'failed') return reply('rejected', 'Mollie hat die Erstattung nicht ausgeführt. Es wurde kein Geld zurückgegeben und kein Ticket gesperrt. Du kannst die Erstattung neu starten.');
  return reply('uncertain', 'Mollie meldet einen unbekannten Stand. Es wurde nichts gesperrt – bitte später erneut prüfen oder im Mollie-Konto nachsehen.');
}
