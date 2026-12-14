/**
 * Razorpay Checkout for the mobile app's web view. The app opens it with the order that
 * /api/mobile/holds/<id>/pay created; nothing here is secret (the key id is public by design,
 * and the server checks the payment's signature and amount with Razorpay before booking).
 *
 * Messages to the app (JSON): { type: "paid", orderId, paymentId, signature } |
 * { type: "failed", message } | { type: "dismissed" }.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const key = q.get("key") ?? "";
  const order = q.get("order") ?? "";
  const amount = Number(q.get("amount"));
  if (!/^rzp_(test|live)_[A-Za-z0-9]{6,40}$/.test(key) || !/^order_[A-Za-z0-9]{8,30}$/.test(order) || !Number.isInteger(amount) || amount < 100) {
    return new Response("Bad request", { status: 400, headers: { "content-type": "text/plain" } });
  }
  const text = (k: string, max: number) => (q.get(k) ?? "").slice(0, max);
  const opts = {
    key, order_id: order, amount, currency: "INR",
    name: text("name", 60), description: text("description", 120),
    prefill: { name: text("prefill_name", 80), email: text("prefill_email", 254) },
    theme: { color: "#5b3df5" },
  };
  const json = JSON.stringify(opts).replace(/</g, "\\u003c");
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex"><title>Payment</title>
<style>html,body{margin:0;height:100%;background:#0f1220;color:#fff;font-family:system-ui,sans-serif}#m{display:grid;place-items:center;height:100%;padding:24px;text-align:center;font-size:15px;color:rgba(255,255,255,.8)}</style>
</head><body><div id="m">Opening secure payment…</div>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<script>
(function () {
  var post = function (m) { try { (window.ReactNativeWebView || window.parent).postMessage(JSON.stringify(m), "*"); } catch (e) {} };
  var el = document.getElementById("m");
  if (!window.Razorpay) { el.textContent = "The payment window could not load. Check your connection."; post({ type: "failed", message: "Checkout could not load." }); return; }
  var opts = ${json};
  opts.handler = function (r) { el.textContent = "Confirming your booking…"; post({ type: "paid", orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }); };
  opts.modal = { ondismiss: function () { post({ type: "dismissed" }); }, confirm_close: true };
  var rzp = new window.Razorpay(opts);
  rzp.on("payment.failed", function (r) { post({ type: "failed", message: (r && r.error && r.error.description) || "The payment didn't go through." }); });
  rzp.open();
})();
</script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } });
}
