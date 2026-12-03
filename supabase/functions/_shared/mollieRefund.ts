// Pure, injectable Mollie refund calls. Money leaves only in refundMolliePayment, after the payment
// is re-read from Mollie and matched to the order. checkMollieRefund only reads.
// Mollie accepting a refund is not the refund: only the provider status 'refunded' is final.
export interface RefundRequest { paymentId: string; orderId: string; refundId: string; amountMinor: number; currency: string }
export type RefundOutcome =
  | { outcome: 'created'; providerRefundId: string; providerStatus: string }
  | { outcome: 'rejected'; code: string };
export type RefundCheck =
  | { outcome: 'found'; providerRefundId: string; providerStatus: string }
  | { outcome: 'not_found' }
  | { outcome: 'mismatch' };
/** The provider may or may not have accepted the refund: never mark it failed. */
export class RefundUncertain extends Error {}

const API = 'https://api.mollie.com/v2';
const PAYMENT_ID = /^tr_[A-Za-z0-9]+$/, REFUND_ID = /^re_[A-Za-z0-9]+$/;
const minor = (value: unknown) => (typeof value === 'string' && /^\d+\.\d{2}$/.test(value) ? Math.round(Number(value) * 100) : NaN);
/** The provider refund belongs to exactly this record: payment, amount, currency, order and refund id. */
const assigned = (refund: any, input: RefundRequest) =>
  typeof refund?.id === 'string' && REFUND_ID.test(refund.id) && typeof refund.status === 'string'
  && refund.paymentId === input.paymentId
  && minor(refund.amount?.value) === input.amountMinor && String(refund.amount?.currency).toUpperCase() === input.currency.toUpperCase()
  && refund.metadata?.refund_id === input.refundId && refund.metadata?.order_id === input.orderId;

async function get(url: string, key: string, request: typeof fetch) {
  let response: Response;
  try { response = await request(url, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) }); } catch { throw new RefundUncertain('Provider unreachable'); }
  if (response.status === 404) return null;
  if (!response.ok) throw new RefundUncertain('Provider read failed');
  try { return await response.json(); } catch { throw new RefundUncertain('Provider answer unreadable'); }
}
/** All refunds of the payment that carry this record's id; an incomplete list is never trusted. */
async function listed(input: RefundRequest, key: string, request: typeof fetch) {
  const page = await get(`${API}/payments/${input.paymentId}/refunds?limit=250`, key, request);
  if (!page || !Array.isArray(page._embedded?.refunds) || page._links?.next) throw new RefundUncertain('Refund list incomplete');
  return page._embedded.refunds.filter((refund: any) => refund?.metadata?.refund_id === input.refundId);
}

/** Read-only: what does Mollie say about the refund of this record? Never sends money. */
export async function checkMollieRefund(input: RefundRequest & { providerRefundId?: string | null }, key: string | undefined, request: typeof fetch = fetch): Promise<RefundCheck> {
  if (!key) throw new RefundUncertain('Provider unavailable');
  if (!PAYMENT_ID.test(input.paymentId)) return { outcome: 'mismatch' };
  let refund: any;
  if (input.providerRefundId) {
    if (!REFUND_ID.test(input.providerRefundId)) return { outcome: 'mismatch' };
    refund = await get(`${API}/payments/${input.paymentId}/refunds/${input.providerRefundId}`, key, request);
    if (!refund) return { outcome: 'not_found' };
    if (refund.id !== input.providerRefundId) return { outcome: 'mismatch' };
  } else {
    const mine = await listed(input, key, request);
    if (!mine.length) return { outcome: 'not_found' };
    if (mine.length > 1) return { outcome: 'mismatch' };
    refund = mine[0];
  }
  if (!assigned(refund, input)) return { outcome: 'mismatch' };
  return { outcome: 'found', providerRefundId: refund.id, providerStatus: refund.status };
}

/** Creates the refund at Mollie. 'created' only means accepted: the caller must look at providerStatus. */
export async function refundMolliePayment(input: RefundRequest, key: string | undefined, request: typeof fetch = fetch): Promise<RefundOutcome> {
  if (!key) throw new RefundUncertain('Provider unavailable');
  if (!PAYMENT_ID.test(input.paymentId) || !Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) return { outcome: 'rejected', code: 'invalid_request' };
  const payment = await get(`${API}/payments/${input.paymentId}`, key, request);
  if (!payment) throw new RefundUncertain('Provider read failed');
  if (payment.id !== input.paymentId || payment.metadata?.order_id !== input.orderId || String(payment.amount?.currency).toUpperCase() !== input.currency.toUpperCase()) return { outcome: 'rejected', code: 'payment_mismatch' };
  if (payment.status !== 'paid') return { outcome: 'rejected', code: 'payment_not_paid' };
  // A refund that already exists for this record is adopted instead of repeated.
  const mine = await listed(input, key, request);
  if (mine.length) {
    if (mine.length > 1 || !assigned(mine[0], input)) throw new RefundUncertain('Earlier refund unexpected');
    return { outcome: 'created', providerRefundId: mine[0].id, providerStatus: mine[0].status };
  }
  const remaining = minor(payment.amountRemaining?.value);
  if (!Number.isSafeInteger(remaining) || remaining < input.amountMinor) return { outcome: 'rejected', code: 'amount_not_available' };
  let response: Response;
  try {
    response = await request(`${API}/payments/${input.paymentId}/refunds`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `refund-${input.refundId}` },
      body: JSON.stringify({
        amount: { currency: input.currency.toUpperCase(), value: (input.amountMinor / 100).toFixed(2) },
        description: `Erstattung Bestellung ${input.orderId.slice(0, 8)}`,
        metadata: { order_id: input.orderId, refund_id: input.refundId },
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch { throw new RefundUncertain('Refund outcome unknown'); }
  if ([400, 404, 422].includes(response.status)) return { outcome: 'rejected', code: `mollie_${response.status}` };
  if (!response.ok) throw new RefundUncertain('Refund outcome unknown');
  let refund: any;
  try { refund = await response.json(); } catch { throw new RefundUncertain('Refund answer unreadable'); }
  if (!assigned(refund, input)) throw new RefundUncertain('Refund answer unexpected');
  return { outcome: 'created', providerRefundId: refund.id, providerStatus: refund.status };
}
