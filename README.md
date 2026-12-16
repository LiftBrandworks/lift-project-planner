# LIFT Brandworks growth planner

Next.js / React / TypeScript. The root route opens the introduction. The existing /embed and /?start=1 entry points open the questionnaire. See squarespace.html for the Code Block for the home and contact pages. Keep the iframe domain aligned with the deployment, and allow its section to grow with the iframe. Preserve the existing frame-ancestors policy.

## Development and tests

Use Node 24 and pnpm. Run pnpm install --frozen-lockfile and pnpm dev with PLANNER_SANDBOX=1 for local review. Run pnpm test for the flow, API, recommendations and mocked transports. Run pnpm build before pnpm test:browser (requires Google Chrome). The browser tests start a local sandbox on port 3198.

Vercel preview deployments always simulate both emails. The result page exposes both previews for the submitted answers and suppresses analytics. Use fictitious details. Set NEXT_PUBLIC_BOOKING_URL to an approved HTTPS scheduling link before building to enable direct booking. Otherwise the CTA opens a draft to info@liftbrandworks.com with the enquiry reference.

## Configuration

- config/client-config.ts holds the catalogue, package inclusions, GBP and USD pricing, budget bands, and campaign fields. The approved table gates numerical fees by currency and service. Only GBP Launch and Growth are enabled. Unconfirmed fees and individual services require a quote. Empty budget bands allow visitors to enter their own amount.
- lib/flow.ts builds the ordered active question list and validates the same fields in the browser and API. lib/recommendation.ts makes a single package or individual recommendation and at most one monthly recommendation. No item prices are added to package totals.
- Use ?category=branding, ?category=marketing or ?category=ai. Combine IDs with commas. Use ?service=seo,agents for specific services from the catalogue, ?package=launch, growth or stratospheric for the corresponding defaults, or ?support=care, marketing or full for partnerships. All defaults are editable. Combine ?package=launch&support=care to request a package plus ongoing support.
- The Squarespace snippet forwards campaign parameters and the host path. It validates the source and origin for project-planner:resize, project-planner:step and project-planner:submitted. Only the parent sends the embedded generate_lead event to dataLayer. Standalone sends it directly. Verify the tag manager mapping before going live.

## Email

Keep credentials server-side. Configure LEAD_EMAIL_TO and a verified LEAD_EMAIL_FROM with RESEND_API_KEY. Alternatively configure SMTP_HOST, SMTP_PORT (587 by default), SMTP_USER, SMTP_PASS and SMTP_FROM. Resend takes precedence. ADMIN_PASSWORD protects the legacy browser-only /admin history. New enquiries do not use localStorage.

In production, configure KV_REST_API_URL and KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN) for one shared HTTPS Redis REST store with EVAL support. An optional stable PLANNER_RECEIPT_SECRET keeps keyed hashes stable across token rotations. Without this store, real submissions fail closed before sending. The sandbox has no external dependencies. Run pnpm test:redis with redis-server and redis-cli on PATH for multi-worker tests using a temporary Unix socket and mocked mail.

Each ten-minute window allows 25 attempts per Vercel client IP and six valid requests per normalised email, including retries. The API returns 429 and Retry-After on throttling. Identical active answers share a canonical reference for 24 hours. Email locks last 120 seconds. Successful sends have separate 24-hour receipts. Redis holds references and keyed hashes rather than raw answers. An ambiguous SMTP failure retains its lock until expiry. SMTP cannot guarantee exactly-once delivery after a lost acknowledgement. Resend uses separate idempotency keys.

The browser requests newline-delimited JSON. The first acceptance event unlocks the plan and triggers generate_lead when the studio enquiry is accepted. The second event confirms whether the visitor email was accepted. Session tracking uses only a plan ID, with a memory guard if storage is blocked. The customer can retry a failed copy with a signed administrator receipt. JSON callers receive a combined response and must check both emailSent and visitorEmailSent. Provider acceptance does not guarantee inbox delivery.

## Recommendation review

Business, goals, services, working arrangement and budgets, preview and contact details are the six stages. Conditional service pages stay ordered. Discovery details are optional. The primary objective and context score the services, with a stable tie-break. Package matching uses website, brand, campaign and integration requirements. Three recurring workstreams qualify for a full partnership. Packages and separately scoped items are shown separately, with comparison prices for out-of-budget work.

## Review before release

Package details were checked against the signed-in Squarespace Services page. Confirm proposed monthly prices, any individual and USD rates, the reach of the Squarespace benefit, the direct conversation address and the production conversion mapping. Do not merge or publish until reviewed.
