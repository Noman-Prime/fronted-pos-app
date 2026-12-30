export const money = (n) => Math.round((Number(n) || 0) * 100) / 100;
export const formatMoney = (n) =>
  "PKR " + money(n).toLocaleString("en-PK", { maximumFractionDigits: 2 });
export const sumCart = (cart) =>
  money(cart.reduce((s, x) => s + money(x.price * x.quantity), 0));
export function totals(cart, discount = 0) {
  const subtotal = sumCart(cart),
    reduction = Math.min(subtotal, Math.max(0, money(discount)));
  return { subtotal, discount: reduction, total: money(subtotal - reduction) };
}
export function orderPayload({
  cart,
  orderType,
  tableId,
  discount,
  businessId,
}) {
  if (!cart.length) throw new Error("Add at least one item.");
  if (orderType === "DINE_IN" && !tableId)
    throw new Error("Select an available dining table.");
  return {
    businessId,
    orderType,
    ...(orderType === "DINE_IN" ? { diningTableId: tableId } : {}),
    discount: totals(cart, discount).discount,
    items: cart.map((x) => ({
      itemType: x.itemType,
      quantity: x.quantity,
      ...(x.itemType === "DEAL" ? { dealId: x.id } : { menuItemId: x.id }),
    })),
  };
}
export function remaining(order) {
  return money(
    Math.max(
      0,
      Number(order.total) -
        (order.payments || []).reduce((s, p) => s + Number(p.amount), 0),
    ),
  );
}
export function settlement(order, method, cash) {
  const due = remaining(order);
  if (
    method === "CASH" &&
    due > 0 &&
    (cash === "" || !Number.isFinite(Number(cash)) || Number(cash) < due)
  )
    throw new Error("Cash received must cover the amount due.");
  return {
    due,
    change: method === "CASH" && due > 0 ? money(Number(cash) - due) : 0,
    body: due > 0 ? { paymentMethod: method, paidAmount: due } : {},
  };
}
export const typeLabel = (t) =>
  ({ DINE_IN: "Dine in", TAKEAWAY: "Takeaway", DELIVERY: "Delivery" })[t] || t;
