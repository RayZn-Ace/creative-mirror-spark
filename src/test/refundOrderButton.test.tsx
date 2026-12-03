import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const invoke = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: (...args: unknown[]) => invoke(...args) } } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import RefundOrderButton, { isMollieRefundable, refundAmounts } from "@/components/admin/RefundOrderButton";

const order = { id: "order-fixture", status: "paid", total_amount: 29.29, service_fee: 2.49, insurance_fee: 1, provider_amount_minor: 2929, payment_provider: "mollie", mollie_payment_id: "tr_fixture", refund_status: null };
const setup = (unresolved = false) => {
  const onRefunded = vi.fn(), onUnresolved = vi.fn(), onCleared = vi.fn();
  render(<RefundOrderButton order={order} unresolved={unresolved} validTickets={2} usedTickets={0} onRefunded={onRefunded} onUnresolved={onUnresolved} onCleared={onCleared} />);
  return { onRefunded, onUnresolved, onCleared };
};
beforeEach(() => invoke.mockReset());

describe("refund button", () => {
  it("is offered only for paid Mollie orders that are not refunded yet", () => {
    expect(isMollieRefundable(order)).toBe(true);
    expect(isMollieRefundable({ ...order, refund_status: "refunded" })).toBe(false);
    expect(isMollieRefundable({ ...order, status: "pending" })).toBe(false);
    expect(isMollieRefundable({ ...order, mollie_payment_id: null })).toBe(false);
    expect(isMollieRefundable({ ...order, payment_provider: "stripe" })).toBe(false);
  });
  it("shows the full amount and the amount without fees", () => {
    expect(refundAmounts(order)).toEqual({ full: 2929, withoutFees: 2580 });
  });
  it("sends nothing until the admin confirms, then refunds the chosen amount", async () => {
    invoke.mockResolvedValue({ data: { ok: true, status: "refunded", amount_minor: 2580, cancelled_tickets: 2 }, error: null });
    const { onRefunded } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Erstatten" }));
    expect(invoke).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText(/Ohne Gebühren/));
    fireEvent.click(screen.getByRole("button", { name: "25,80 € jetzt erstatten" }));
    await waitFor(() => expect(onRefunded).toHaveBeenCalledWith({ orderId: "order-fixture", amountMinor: 2580, cancelledTickets: 2 }));
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("refund-order", { body: { order_id: "order-fixture", mode: "without_fees" } });
  });
  it("keeps an unclear outcome visible instead of reporting success", async () => {
    invoke.mockResolvedValue({ data: { ok: false, status: "uncertain", message: "Mollie hat nicht eindeutig geantwortet." }, error: null });
    const { onRefunded, onUnresolved } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Erstatten" }));
    fireEvent.click(screen.getByRole("button", { name: "29,29 € jetzt erstatten" }));
    expect((await screen.findByRole("alert")).textContent).toContain("nicht eindeutig");
    expect(onUnresolved).toHaveBeenCalledWith("order-fixture");
    expect(onRefunded).not.toHaveBeenCalled();
  });
  it("shows a refusal and leaves the order untouched", async () => {
    invoke.mockResolvedValue({ data: { ok: false, status: "rejected", message: "Mollie hat die Erstattung abgelehnt." }, error: null });
    const { onRefunded, onUnresolved } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Erstatten" }));
    fireEvent.click(screen.getByRole("button", { name: "29,29 € jetzt erstatten" }));
    expect((await screen.findByRole("alert")).textContent).toContain("abgelehnt");
    expect(onRefunded).not.toHaveBeenCalled(); expect(onUnresolved).not.toHaveBeenCalled();
  });
  it("shows a refund Mollie accepted but has not executed as open, not as refunded", async () => {
    invoke.mockResolvedValue({ data: { ok: false, status: "pending", message: "Mollie hat die Erstattung angenommen, aber noch nicht ausgeführt." }, error: null });
    const { onRefunded, onUnresolved } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Erstatten" }));
    fireEvent.click(screen.getByRole("button", { name: "29,29 € jetzt erstatten" }));
    expect((await screen.findByRole("alert")).textContent).toContain("noch nicht ausgeführt");
    expect(onUnresolved).toHaveBeenCalledWith("order-fixture");
    expect(onRefunded).not.toHaveBeenCalled();
  });
  it("checking an open refund sends no amount, so it cannot start a payout", async () => {
    invoke.mockResolvedValue({ data: { ok: true, status: "refunded", amount_minor: 2929, cancelled_tickets: 2 }, error: null });
    const { onRefunded } = setup(true);
    fireEvent.click(screen.getByRole("button", { name: "Erstattung prüfen" }));
    fireEvent.click(screen.getByRole("button", { name: "Erneut prüfen" }));
    await waitFor(() => expect(onRefunded).toHaveBeenCalledWith({ orderId: "order-fixture", amountMinor: 2929, cancelledTickets: 2 }));
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("refund-order", { body: { order_id: "order-fixture", check_only: true } });
  });
  it("a check that ends without a refund frees the order for a deliberate new attempt", async () => {
    invoke.mockResolvedValue({ data: { ok: false, status: "rejected", message: "Mollie hat die Erstattung nicht ausgeführt." }, error: null });
    const { onRefunded, onCleared } = setup(true);
    fireEvent.click(screen.getByRole("button", { name: "Erstattung prüfen" }));
    fireEvent.click(screen.getByRole("button", { name: "Erneut prüfen" }));
    expect((await screen.findByRole("alert")).textContent).toContain("nicht ausgeführt");
    expect(onCleared).toHaveBeenCalledWith("order-fixture");
    expect(onRefunded).not.toHaveBeenCalled();
  });
});
