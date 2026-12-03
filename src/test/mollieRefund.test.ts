// @vitest-environment node
// Mocked requests only: nothing here reaches Mollie.
import { it, expect, vi } from 'vitest';
import { refundMolliePayment, RefundUncertain } from '../../supabase/functions/_shared/mollieRefund';
const input = { paymentId: 'tr_fixture', orderId: 'order-fixture', refundId: 'refund-fixture', amountMinor: 1474, currency: 'EUR' };
const payment = (change: Record<string, unknown> = {}) => ({ id: 'tr_fixture', status: 'paid', metadata: { order_id: 'order-fixture' }, amount: { value: '14.74', currency: 'EUR' }, amountRemaining: { value: '14.74', currency: 'EUR' }, ...change });
const ok = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const none = { _embedded: { refunds: [] } };
const created = { id: 're_fixture', status: 'queued', amount: { value: '14.74', currency: 'EUR' } };
const posts = (request: ReturnType<typeof vi.fn>) => request.mock.calls.filter(call => call[1]?.method === 'POST');

it('refunds the verified payment once, with the exact amount and a key tied to the refund record', async () => {
  const request = vi.fn().mockImplementationOnce(() => ok(payment())).mockImplementationOnce(() => ok(none)).mockImplementationOnce(() => ok(created, 201));
  expect(await refundMolliePayment(input, 'fixture', request)).toEqual({ outcome: 'created', providerRefundId: 're_fixture', providerStatus: 'queued' });
  expect(posts(request)).toHaveLength(1);
  const [url, init] = posts(request)[0];
  expect(url).toBe('https://api.mollie.com/v2/payments/tr_fixture/refunds');
  expect(init.headers['Idempotency-Key']).toBe('refund-refund-fixture');
  const body = JSON.parse(init.body);
  expect(body.amount).toEqual({ currency: 'EUR', value: '14.74' });
  expect(body.metadata).toEqual({ order_id: 'order-fixture', refund_id: 'refund-fixture' });
});
it('adopts an earlier refund for the same record instead of paying out again', async () => {
  const request = vi.fn().mockImplementationOnce(() => ok(payment({ amountRemaining: { value: '0.00', currency: 'EUR' } }))).mockImplementationOnce(() => ok({ _embedded: { refunds: [{ id: 're_earlier', status: 'pending', metadata: { refund_id: 'refund-fixture' } }] } }));
  expect(await refundMolliePayment(input, 'fixture', request)).toEqual({ outcome: 'created', providerRefundId: 're_earlier', providerStatus: 'pending' });
  expect(posts(request)).toHaveLength(0);
});
for (const [name, change, code] of [
  ['another order', { metadata: { order_id: 'other' } }, 'payment_mismatch'],
  ['another payment', { id: 'tr_other' }, 'payment_mismatch'],
  ['another currency', { amount: { value: '14.74', currency: 'CHF' } }, 'payment_mismatch'],
  ['an unpaid payment', { status: 'open' }, 'payment_not_paid'],
  ['too little left to refund', { amountRemaining: { value: '14.73', currency: 'EUR' } }, 'amount_not_available'],
  ['nothing left to refund', { amountRemaining: undefined }, 'amount_not_available'],
] as const) it(`sends no money for ${name}`, async () => {
  const request = vi.fn().mockImplementationOnce(() => ok(payment(change))).mockImplementation(() => ok(none));
  expect(await refundMolliePayment(input, 'fixture', request)).toEqual({ outcome: 'rejected', code });
  expect(posts(request)).toHaveLength(0);
});
it('a clear refusal by Mollie is a rejection', async () => {
  const request = vi.fn().mockImplementationOnce(() => ok(payment())).mockImplementationOnce(() => ok(none)).mockImplementationOnce(() => ok({}, 422));
  expect(await refundMolliePayment(input, 'fixture', request)).toEqual({ outcome: 'rejected', code: 'mollie_422' });
});
it('a lost or broken answer is never treated as failed or as done', async () => {
  const lost = vi.fn().mockImplementationOnce(() => ok(payment())).mockImplementationOnce(() => ok(none)).mockRejectedValueOnce(new Error('offline'));
  await expect(refundMolliePayment(input, 'fixture', lost)).rejects.toBeInstanceOf(RefundUncertain);
  const broken = vi.fn().mockImplementationOnce(() => ok(payment())).mockImplementationOnce(() => ok(none)).mockImplementationOnce(() => ok({}, 503));
  await expect(refundMolliePayment(input, 'fixture', broken)).rejects.toBeInstanceOf(RefundUncertain);
  const wrongAmount = vi.fn().mockImplementationOnce(() => ok(payment())).mockImplementationOnce(() => ok(none)).mockImplementationOnce(() => ok({ ...created, amount: { value: '1.00', currency: 'EUR' } }, 201));
  await expect(refundMolliePayment(input, 'fixture', wrongAmount)).rejects.toBeInstanceOf(RefundUncertain);
  const unreadable = vi.fn().mockImplementationOnce(() => ok({}, 500));
  await expect(refundMolliePayment(input, 'fixture', unreadable)).rejects.toBeInstanceOf(RefundUncertain);
  expect(posts(unreadable)).toHaveLength(0);
});
it('does nothing without a provider key or with an invalid amount', async () => {
  const request = vi.fn();
  await expect(refundMolliePayment(input, undefined, request)).rejects.toBeInstanceOf(RefundUncertain);
  expect(await refundMolliePayment({ ...input, amountMinor: 0 }, 'fixture', request)).toEqual({ outcome: 'rejected', code: 'invalid_request' });
  expect(request).not.toHaveBeenCalled();
});
