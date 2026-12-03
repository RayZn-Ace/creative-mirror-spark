// @vitest-environment node
// Mocked requests only: nothing here reaches Mollie.
import { it, expect, vi } from 'vitest';
import { checkMollieRefund, refundMolliePayment, RefundUncertain } from '../../supabase/functions/_shared/mollieRefund';
const input = { paymentId: 'tr_fixture', orderId: 'order-fixture', refundId: 'refund-fixture', amountMinor: 1474, currency: 'EUR' };
const payment = (change: Record<string, unknown> = {}) => ({ id: 'tr_fixture', status: 'paid', metadata: { order_id: 'order-fixture' }, amount: { value: '14.74', currency: 'EUR' }, amountRemaining: { value: '14.74', currency: 'EUR' }, ...change });
const ok = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const none = { _embedded: { refunds: [] } };
const created = { id: 're_fixture', paymentId: 'tr_fixture', status: 'queued', amount: { value: '14.74', currency: 'EUR' }, metadata: { order_id: 'order-fixture', refund_id: 'refund-fixture' } };
const list = (...refunds: unknown[]) => ({ _embedded: { refunds }, _links: {} });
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
  const request = vi.fn().mockImplementationOnce(() => ok(payment({ amountRemaining: { value: '0.00', currency: 'EUR' } }))).mockImplementationOnce(() => ok(list({ ...created, id: 're_earlier', status: 'pending' })));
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
it('an accepted refund is handed on with Mollie\'s own status, never as done', async () => {
  for (const status of ['queued', 'pending', 'processing', 'refunded', 'failed', 'canceled']) {
    const request = vi.fn().mockImplementationOnce(() => ok(payment())).mockImplementationOnce(() => ok(none)).mockImplementationOnce(() => ok({ ...created, status }, 201));
    expect(await refundMolliePayment(input, 'fixture', request)).toEqual({ outcome: 'created', providerRefundId: 're_fixture', providerStatus: status });
  }
});
it('an answer for another payment, order or refund record is not adopted', async () => {
  for (const change of [{ paymentId: 'tr_other' }, { metadata: { order_id: 'other', refund_id: 'refund-fixture' } }, { metadata: { order_id: 'order-fixture', refund_id: 'other' } }, { id: 'tr_fixture' }, { status: undefined }, { amount: { value: '14.74', currency: 'CHF' } }]) {
    const request = vi.fn().mockImplementationOnce(() => ok(payment())).mockImplementationOnce(() => ok(none)).mockImplementationOnce(() => ok({ ...created, ...change }, 201));
    await expect(refundMolliePayment(input, 'fixture', request)).rejects.toBeInstanceOf(RefundUncertain);
  }
  const earlierWrong = vi.fn().mockImplementationOnce(() => ok(payment())).mockImplementationOnce(() => ok(list({ ...created, amount: { value: '1.00', currency: 'EUR' } })));
  await expect(refundMolliePayment(input, 'fixture', earlierWrong)).rejects.toBeInstanceOf(RefundUncertain);
  expect(posts(earlierWrong)).toHaveLength(0);
  const truncated = vi.fn().mockImplementationOnce(() => ok(payment())).mockImplementationOnce(() => ok({ _embedded: { refunds: [] }, _links: { next: { href: 'x' } } }));
  await expect(refundMolliePayment(input, 'fixture', truncated)).rejects.toBeInstanceOf(RefundUncertain);
  expect(posts(truncated)).toHaveLength(0);
});
it('checking reads the known refund and never sends money', async () => {
  for (const status of ['queued', 'pending', 'processing', 'refunded', 'failed', 'canceled', 'something_new']) {
    const request = vi.fn().mockImplementation(() => ok({ ...created, status }));
    expect(await checkMollieRefund({ ...input, providerRefundId: 're_fixture' }, 'fixture', request)).toEqual({ outcome: 'found', providerRefundId: 're_fixture', providerStatus: status });
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toBe('https://api.mollie.com/v2/payments/tr_fixture/refunds/re_fixture');
    expect(request.mock.calls[0][1].method).toBeUndefined();
  }
});
it('checking without a stored id finds the refund by the record id, read-only', async () => {
  const request = vi.fn().mockImplementation(() => ok(list({ ...created, id: 're_other', metadata: { order_id: 'x', refund_id: 'someone-else' } }, { ...created, status: 'refunded' })));
  expect(await checkMollieRefund(input, 'fixture', request)).toEqual({ outcome: 'found', providerRefundId: 're_fixture', providerStatus: 'refunded' });
  expect(await checkMollieRefund(input, 'fixture', vi.fn().mockImplementation(() => ok(none)))).toEqual({ outcome: 'not_found' });
  expect(await checkMollieRefund(input, 'fixture', vi.fn().mockImplementation(() => ok(list(created, { ...created, id: 're_second' }))))).toEqual({ outcome: 'mismatch' });
  expect(posts(request)).toHaveLength(0);
});
it('a checked refund that belongs elsewhere is a mismatch, an unclear answer stays unclear', async () => {
  const known = { ...input, providerRefundId: 're_fixture' };
  for (const change of [{ id: 're_other' }, { paymentId: 'tr_other' }, { amount: { value: '14.73', currency: 'EUR' } }, { amount: { value: '14.74', currency: 'USD' } }, { metadata: { order_id: 'other', refund_id: 'refund-fixture' } }, { metadata: undefined }, { status: 7 }])
    expect(await checkMollieRefund(known, 'fixture', vi.fn().mockImplementation(() => ok({ ...created, status: 'refunded', ...change })))).toEqual({ outcome: 'mismatch' });
  expect(await checkMollieRefund({ ...known, providerRefundId: 'tr_fixture' }, 'fixture', vi.fn())).toEqual({ outcome: 'mismatch' });
  expect(await checkMollieRefund(known, 'fixture', vi.fn().mockImplementation(() => ok({}, 404)))).toEqual({ outcome: 'not_found' });
  await expect(checkMollieRefund(known, 'fixture', vi.fn().mockImplementation(() => ok({}, 503)))).rejects.toBeInstanceOf(RefundUncertain);
  await expect(checkMollieRefund(known, 'fixture', vi.fn().mockRejectedValue(new Error('offline')))).rejects.toBeInstanceOf(RefundUncertain);
  await expect(checkMollieRefund(known, undefined, vi.fn())).rejects.toBeInstanceOf(RefundUncertain);
  await expect(checkMollieRefund(input, 'fixture', vi.fn().mockImplementation(() => ok({ _embedded: { refunds: [] }, _links: { next: { href: 'x' } } })))).rejects.toBeInstanceOf(RefundUncertain);
});
