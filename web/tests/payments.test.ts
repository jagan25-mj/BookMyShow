import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { checkoutSignature, isOrderId, isPaymentId, sameSignature, webhookSignature } from "../lib/payments.ts";

test("checkout signature matches Razorpay's documented formula", () => {
  const want = createHmac("sha256", "s3cret").update("order_ABC123xyz|pay_XYZ987abc").digest("hex");
  assert.equal(checkoutSignature("order_ABC123xyz", "pay_XYZ987abc", "s3cret"), want);
});

test("webhook signature is an HMAC of the raw body", () => {
  const body = '{"event":"payment.captured"}';
  assert.equal(webhookSignature(body, "wh"), createHmac("sha256", "wh").update(body).digest("hex"));
});

test("sameSignature rejects anything but the exact hex digest", () => {
  const sig = checkoutSignature("order_A1B2C3D4E5", "pay_A1B2C3D4E5", "k");
  assert.equal(sameSignature(sig, sig), true);
  assert.equal(sameSignature(sig, sig.toUpperCase()), true);
  assert.equal(sameSignature(sig, sig.slice(0, 62) + "00"), sig.endsWith("00"));
  assert.equal(sameSignature(sig, ""), false);
  assert.equal(sameSignature(sig, undefined), false);
  assert.equal(sameSignature(sig, sig + "00"), false);
  assert.equal(sameSignature(sig, "zz".repeat(32)), false);
});

test("ids must look like Razorpay ids", () => {
  assert.equal(isOrderId("order_Jk3lP0aQ9xYz"), true);
  assert.equal(isOrderId("order_../../x"), false);
  assert.equal(isPaymentId("pay_Jk3lP0aQ9xYz"), true);
  assert.equal(isPaymentId("pay_"), false);
  assert.equal(isPaymentId(42), false);
});
