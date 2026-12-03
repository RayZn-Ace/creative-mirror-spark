// Pure, injectable Mollie refund call. Money leaves only after the payment is
// re-read from Mollie and matched to the order; a retry reuses the same refund id,
// so it can never pay out twice.
export interface RefundRequest { paymentId: string; orderId: string; refundId: string; amountMinor: number; currency: string }
export type RefundOutcome =
  | { outcome: 'created'; providerRefundId: string; providerStatus: string }
  | { outcome: 'rejected'; code: string };
/** The provider may or may not have accepted the refund: never mark it failed, retry instead. */
export class RefundUncertain extends Error {}

const API = 'https://api.mollie.com/v2';
const minor = (value: unknown) => (typeof value === 'string' && /^\d+\.\d{2}$/.test(value) ? Math.round(Number(value) * 100) : NaN);

export async function refundMolliePayment(input: RefundRequest, key: string | undefined, request: typeof fetch = fetch): Promise<RefundOutcome> {
  if (!key) throw new RefundUncertain('Provider unavailable');
  if (!/^tr_[A-Za-z0-9]+$/.test(input.paymentId) || !Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) return { outcome: 'rejected', code: 'invalid_request' };
  const headers = { Authorization: `Bearer ${key}` };
  const read = async (url: string) => {
    let response: Response;
    try { response = await request(url, { headers, signal: AbortSignal.timeout(8000) }); } catch { throw new RefundUncertain('Provider unreachable'); }
    if (!response.ok) throw new RefundUncertain('Provider read failed');
    try { return await response.json(); } catch { throw new RefundUncertain('Provider answer unreadable'); }
  };
  const payment = await read(`${API}/payments/${input.paymentId}`);
  if (payment.id !== input.paymentId || payment.metadata?.order_id !== input.orderId || String(payment.amount?.currency).toUpperCase() !== input.currency.toUpperCase()) return { outcome: 'rejected', code: 'payment_mismatch' };
  if (payment.status !== 'paid') return { outcome: 'rejected', code: 'payment_not_paid' };
  // An earlier attempt whose answer was lost shows up here and is adopted instead of repeated.
  const listed = await read(`${API}/payments/${input.paymentId}/refunds?limit=250`);
  const earlier = (listed?._embedded?.refunds ?? []).find((refund: any) => refund?.metadata?.refund_id === input.refundId);
  if (earlier) {
    if (earlier.status === 'failed' || earlier.status === 'canceled') return { outcome: 'rejected', code: `provider_${earlier.status}` };
    return { outcome: 'created', providerRefundId: String(earlier.id), providerStatus: String(earlier.status) };
  }
  const remaining = minor(payment.amountRemaining?.value);
  if (!Number.isSafeInteger(remaining) || remaining < input.amountMinor) return { outcome: 'rejected', code: 'amount_not_available' };
  let response: Response;
  try {
    response = await request(`${API}/payments/${input.paymentId}/refunds`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json', 'Idempotency-Key': `refund-${input.refundId}` },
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
  if (typeof refund?.id !== 'string' || !/^re_[A-Za-z0-9]+$/.test(refund.id) || minor(refund.amount?.value) !== input.amountMinor) throw new RefundUncertain('Refund answer unexpected');
  return { outcome: 'created', providerRefundId: refund.id, providerStatus: String(refund.status ?? 'unknown') };
}
