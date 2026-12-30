import test from "node:test";
import assert from "node:assert/strict";
import { totals, orderPayload, settlement, remaining } from "../src/domain.mjs";
const cart = [
  { id: "food-1", itemType: "MENU_ITEM", price: 1200, quantity: 1 },
  { id: "deal-1", itemType: "DEAL", price: 50, quantity: 4 },
];
test("bill totals and fixed discount", () =>
  assert.deepEqual(totals(cart, 100), {
    subtotal: 1400,
    discount: 100,
    total: 1300,
  }));
test("discount cannot exceed subtotal", () =>
  assert.equal(totals(cart, 9000).total, 0));
test("dine-in requires table", () =>
  assert.throws(
    () => orderPayload({ cart, orderType: "DINE_IN", discount: 0 }),
    /table/,
  ));
test("order payload uses exact identifiers and item types", () =>
  assert.deepEqual(
    orderPayload({
      cart,
      orderType: "TAKEAWAY",
      discount: 100,
      businessId: "biz",
    }),
    {
      businessId: "biz",
      orderType: "TAKEAWAY",
      discount: 100,
      items: [
        { itemType: "MENU_ITEM", quantity: 1, menuItemId: "food-1" },
        { itemType: "DEAL", quantity: 4, dealId: "deal-1" },
      ],
    },
  ));
test("cash settlement sends due rather than cash tendered", () =>
  assert.deepEqual(settlement({ total: 1300, payments: [] }, "CASH", 1500), {
    due: 1300,
    change: 200,
    body: { paymentMethod: "CASH", paidAmount: 1300 },
  }));
test("cash shortage rejected", () =>
  assert.throws(
    () => settlement({ total: 1300, payments: [] }, "CASH", 1200),
    /cover/,
  ));
test("partial payment only needs remaining balance", () =>
  assert.equal(remaining({ total: 1000, payments: [{ amount: 300 }] }), 700));
test("fully paid order can be completed without recording duplicate payment", () =>
  assert.deepEqual(
    settlement({ total: 100, payments: [{ amount: 100 }] }, "CARD", ""),
    { due: 0, change: 0, body: {} },
  ));
