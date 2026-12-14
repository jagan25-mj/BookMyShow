import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Razorpay over its REST API. Keys come from the host's environment:
 *   RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET   (rzp_test_… while testing)
 *   RAZORPAY_WEBHOOK_SECRET                  (the secret set on the dashboard webhook)
 */
/** RAZORPAY_API_BASE points tests at a local stand-in; only loopback addresses are accepted. */
const API = /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(process.env.RAZORPAY_API_BASE ?? "") && process.env.NODE_ENV !== "production"
  ? `${process.env.RAZORPAY_API_BASE}/v1`
  : "https://api.razorpay.com/v1";

export const razorpayKeyId = () => (process.env.RAZORPAY_KEY_ID ?? "").trim();
const keySecret = () => (process.env.RAZORPAY_KEY_SECRET ?? "").trim();
export const isTestMode = () => razorpayKeyId().startsWith("rzp_test_");

/** Constant-time comparison of two hex signatures. */
export function sameSignature(expected: string, given: unknown): boolean {
  if (typeof given !== "string" || !/^[0-9a-f]{64}$/i.test(given)) return false;
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(given.toLowerCase(), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The signature Checkout returns: HMAC-SHA256 of "order_id|payment_id" with the key secret. */
export function checkoutSignature(orderId: string, paymentId: string, secret = keySecret()): string {
  return createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}

/** The X-Razorpay-Signature of a webhook: HMAC-SHA256 of the raw body with the webhook secret. */
export function webhookSignature(rawBody: string, secret = (process.env.RAZORPAY_WEBHOOK_SECRET ?? "").trim()): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const auth = Buffer.from(`${razorpayKeyId()}:${keySecret()}`).toString("base64");
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Basic ${auth}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { code?: string; description?: string } };
  if (!res.ok) {
    throw new Error(`RAZORPAY_${res.status}: ${json.error?.code ?? ""} ${json.error?.description ?? ""}`.trim());
  }
  return json;
}

export interface RzpOrder { id: string; amount: number; currency: string; status: string }
export interface RzpPayment { id: string; order_id: string; amount: number; currency: string; status: "created" | "authorized" | "captured" | "refunded" | "failed"; method?: string }
export interface RzpRefund { id: string; amount: number; status: string }

export const createOrder = (amountPaise: number, receipt: string, notes: Record<string, string>) =>
  call<RzpOrder>("POST", "/orders", { amount: amountPaise, currency: "INR", receipt: receipt.slice(0, 40), notes });

export const fetchPayment = (paymentId: string) => call<RzpPayment>("GET", `/payments/${encodeURIComponent(paymentId)}`);

export const capturePayment = (paymentId: string, amountPaise: number) =>
  call<RzpPayment>("POST", `/payments/${encodeURIComponent(paymentId)}/capture`, { amount: amountPaise, currency: "INR" });

export const refundPayment = (paymentId: string, amountPaise: number, notes: Record<string, string>) =>
  call<RzpRefund>("POST", `/payments/${encodeURIComponent(paymentId)}/refund`, { amount: amountPaise, speed: "normal", notes });

export const isOrderId = (v: unknown): v is string => typeof v === "string" && /^order_[A-Za-z0-9]{8,30}$/.test(v);
export const isPaymentId = (v: unknown): v is string => typeof v === "string" && /^pay_[A-Za-z0-9]{8,30}$/.test(v);
