import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args) } }));

import { useCheckoutPreview, checkoutCouponDecision } from "@/hooks/useCheckoutPreview";

type Props = { quantities: Record<string, number>; codeText: string; applied: boolean; insurance: boolean };
const deferred = <T,>() => { let resolve!: (v: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; };
const valid = { coupon_valid: true, coupon_label: "5%", ticket_total: 13, discount: 0.65, service_fee: 2.39, insurance_fee: 0, total: 14.74 };
const setup = (initial: Props) => renderHook((p: Props) => useCheckoutPreview({ eventId: "event-1", debounceMs: 0, ...p }), { initialProps: initial });

beforeEach(() => rpc.mockReset());
afterEach(() => vi.restoreAllMocks());

describe("coupon checkout gate", () => {
  it("blocks checkout while an applied code is still being checked", async () => {
    const pending = deferred<{ data: unknown; error: null }>();
    rpc.mockReturnValue(pending.promise);
    const { result } = setup({ quantities: { cat: 1 }, codeText: "SGGNIKOLAUS", applied: true, insurance: false });
    expect(result.current.couponStatus).toBe("pending");
    expect(result.current.decision.ok).toBe(false);
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    expect(result.current.decision.ok).toBe(false);
  });

  it("blocks after a failed check and allows re-checking", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "network" } });
    const { result } = setup({ quantities: { cat: 1 }, codeText: "SGGNIKOLAUS", applied: true, insurance: false });
    await waitFor(() => expect(result.current.couponStatus).toBe("error"));
    expect(result.current.decision).toEqual({ ok: false, discountCode: null, message: expect.stringContaining("nicht geprüft") });

    rpc.mockRejectedValueOnce(new Error("offline"));
    act(() => result.current.retry());
    expect(result.current.couponStatus).toBe("pending");
    await waitFor(() => expect(result.current.couponStatus).toBe("error"));

    rpc.mockResolvedValueOnce({ data: valid, error: null });
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.couponStatus).toBe("valid"));
    expect(result.current.decision).toEqual({ ok: true, discountCode: "SGGNIKOLAUS", message: null });
    expect(rpc).toHaveBeenCalledTimes(3);
  });

  it("never confirms a newer selection with a late answer for an older one", async () => {
    const first = deferred<{ data: unknown; error: null }>();
    const second = deferred<{ data: unknown; error: null }>();
    rpc.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { result, rerender } = setup({ quantities: { cat: 1 }, codeText: "SGGNIKOLAUS", applied: true, insurance: false });
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));

    rerender({ quantities: { cat: 2 }, codeText: "SGGNIKOLAUS", applied: true, insurance: false });
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    expect(rpc.mock.calls[1][1]).toMatchObject({ p_items: [{ ticketId: "cat", quantity: 2 }], p_code: "SGGNIKOLAUS" });

    await act(async () => { first.resolve({ data: valid, error: null }); });
    expect(result.current.couponStatus).toBe("pending");
    expect(result.current.decision.ok).toBe(false);

    await act(async () => { second.resolve({ data: { coupon_valid: false, coupon_reason: "Mindestbestellwert nicht erreicht." }, error: null }); });
    expect(result.current.couponStatus).toBe("invalid");
    expect(result.current.decision).toEqual({ ok: false, discountCode: null, message: expect.stringContaining("Mindestbestellwert") });
  });

  it("invalidates a confirmed code when selection or ticket protection changes", async () => {
    rpc.mockResolvedValueOnce({ data: valid, error: null });
    const { result, rerender } = setup({ quantities: { cat: 1 }, codeText: "SGGNIKOLAUS", applied: true, insurance: false });
    await waitFor(() => expect(result.current.couponStatus).toBe("valid"));

    rpc.mockReturnValueOnce(new Promise(() => {}));
    rerender({ quantities: { cat: 1 }, codeText: "SGGNIKOLAUS", applied: true, insurance: true });
    expect(result.current.couponStatus).toBe("pending");
    expect(result.current.preview).toBeNull();
    expect(result.current.decision.ok).toBe(false);
  });

  it("does not silently drop a typed but unapplied code", () => {
    const { result } = setup({ quantities: { cat: 1 }, codeText: "SGGNIKOLAUSX", applied: false, insurance: false });
    expect(result.current.couponStatus).toBe("unapplied");
    expect(result.current.decision.ok).toBe(false);
  });

  it("passes a confirmed code to checkout", async () => {
    rpc.mockResolvedValueOnce({ data: valid, error: null });
    const { result } = setup({ quantities: { cat: 1 }, codeText: " SGGNIKOLAUS ", applied: true, insurance: false });
    await waitFor(() => expect(result.current.decision).toEqual({ ok: true, discountCode: "SGGNIKOLAUS", message: null }));
    expect(rpc).toHaveBeenCalledWith("preview_checkout_total", { p_event: "event-1", p_items: [{ ticketId: "cat", quantity: 1 }], p_code: "SGGNIKOLAUS", p_insurance: false });
  });

  it("keeps regular checkout without a code, even if the price preview fails", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "network" } });
    const { result } = setup({ quantities: { cat: 1 }, codeText: "", applied: false, insurance: false });
    expect(result.current.decision).toEqual({ ok: true, discountCode: null, message: null });
    await waitFor(() => expect(result.current.preview?.error).toBeTruthy());
    expect(result.current.couponStatus).toBe("none");
    expect(result.current.decision).toEqual({ ok: true, discountCode: null, message: null });
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_code: null });
  });

  it("decision rejects every unconfirmed status", () => {
    for (const s of ["unapplied", "pending", "error", "invalid"] as const) expect(checkoutCouponDecision(s, "X").ok).toBe(false);
    expect(checkoutCouponDecision("none", "")).toEqual({ ok: true, discountCode: null, message: null });
  });
});
