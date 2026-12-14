# Razorpay billing lifecycle

The API uses Razorpay's HTTPS Orders and Payments endpoints with HTTP Basic
authentication. It needs only the server-side RAZORPAY_KEY_ID and
RAZORPAY_KEY_SECRET settings. No Razorpay SDK or webhook secret is used.

Paid prices on the marketing page are explicitly marked as proposed. The
server-side price catalog therefore leaves every paid plan and billing cycle
unconfigured. Order creation returns BILLING_PLAN_NOT_CONFIGURED until the
business approves an amount in currency subunits and its ISO currency for each
Freelancer/Agency monthly/yearly combination. The preview UI prices must not be
used as charge amounts.

When a price is approved, an authenticated client creates an order with
POST /api/v1/billing/orders, a planId, a billingCycle, and a stable
Idempotency-Key header. The server chooses the catalog price, creates a local
order record before calling Razorpay, then stores the Razorpay order ID. The
response exposes only the public key ID needed by Checkout.

Checkout completion is sent to POST /api/v1/billing/verify with the local
order ID, Razorpay order/payment IDs, and Checkout signature. The API checks
the HMAC signature, confirms that the local order belongs to the logged-in
user, then independently fetches the order and payment from Razorpay. It checks
the expected amount, currency, order/payment relationship, paid order state,
and captured payment state before recording the payment and activating the
subscription period. Browser-supplied payment status is ignored.

Clients can call GET /api/v1/billing/orders/:orderId/status to reconcile
pending/authorized/failed attempts against Razorpay's authenticated order and
payments APIs. A failed attempt remains retryable; pending or authorized
payments do not activate access. Repeated verification is idempotent.

There is no webhook endpoint and no webhook-secret configuration. Without
webhooks, payment changes are reconciled only when an authenticated client
calls the status endpoint; the API cannot receive automatic background
updates while the client is away. The current subscription record represents
the paid plan period; automatic recurring collection/renewal is not configured.
