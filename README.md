# LIFT Brandworks growth planner

Next.js / React / TypeScript. The root route and /embed open the same introduction. Embedded service and package links keep their selections behind the cover. Standalone links with valid preselected services or packages still start on step one. Use ?start=1 on either route to skip the cover. See squarespace.html for the Code Block for the home and contact pages. Keep the iframe domain aligned with the deployment, and allow its section to grow with the iframe. Preserve the existing frame-ancestors policy.

## Development and tests

Use Node 24 and pnpm. Run pnpm install --frozen-lockfile and pnpm dev with PLANNER_SANDBOX=1 for local review. Run pnpm test for the flow, API, recommendations and mocked transports. Run pnpm build before pnpm test:browser (requires Google Chrome). The browser tests start a local sandbox on port 3198.

Vercel preview deployments always simulate both emails. The result page exposes both previews for the submitted answers and suppresses analytics. Use fictitious details. Set NEXT_PUBLIC_BOOKING_URL to an approved HTTPS scheduling link before building to enable direct booking. Otherwise the CTA opens a draft to rob@robertallenfocus.com with the enquiry reference.

## Configuration

- config/client-config.ts holds the catalogue, package inclusions, GBP and USD pricing, budget bands, and campaign fields. The approved table gates numerical fees by currency and service. Only GBP Launch and Growth are enabled. Unconfirmed fees and individual services require a quote. Empty budget bands allow visitors to enter their own amount.
- lib/flow.ts builds the ordered active question list and validates the same fields in the browser and API. lib/recommendation.ts makes a single package or individual recommendation and at most one monthly recommendation. No item prices are added to package totals.
- Use ?category=branding, ?category=marketing or ?category=ai. Combine IDs with commas. Use ?service=seo,agents for specific services from the catalogue, ?package=launch, growth or stratospheric for the corresponding defaults, or ?support=care, marketing or full for partnerships. All defaults are editable. Combine ?package=launch&support=care to request a package plus ongoing support.
- The Squarespace snippet forwards campaign parameters and the host path. It validates the source and origin for project-planner:resize, project-planner:step and project-planner:submitted. Only the parent sends the embedded generate_lead event to dataLayer. Standalone sends it directly. Verify the tag manager mapping before going live.

## Email

Keep credentials server-side. Internal briefs and customer reply-to addresses use leadInbox in config/client-config.ts (rob@robertallenfocus.com). The legacy LEAD_EMAIL_TO value no longer controls delivery. The personalised plan is a separate message addressed only to the validated visitor email. Configure a verified LEAD_EMAIL_FROM with RESEND_API_KEY. Alternatively configure SMTP_HOST, SMTP_PORT (587 by default), SMTP_USER, SMTP_PASS and SMTP_FROM. Resend takes precedence. ADMIN_PASSWORD protects the legacy browser-only /admin history. New enquiries do not use localStorage.

In production, configure KV_REST_API_URL and KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN) for one shared HTTPS Redis REST store with EVAL support. An optional stable PLANNER_RECEIPT_SECRET keeps keyed hashes stable across token rotations. Without this store, real submissions fail closed before sending. The sandbox has no external dependencies. Run pnpm test:redis with redis-server and redis-cli on PATH for multi-worker tests using a temporary Unix socket, mocked Resend and an isolated loopback SMTP capture server. This verifies message routing without sending externally.

Each ten-minute window allows 25 attempts per Vercel client IP and six valid requests per normalised email, including retries. The API returns 429 and Retry-After on throttling. Identical active answers share a canonical reference for 24 hours. Redis holds keyed hashes and canonical references. It keeps separate acceptance receipts for each message for 24 hours. The Resend transport uses separate idempotency keys for each message and a 120-second lease. An expired worker cannot complete or release a replacement lease. A definite rejection releases the corresponding lease. An ambiguous SMTP outcome retains a 24-hour hold because a Message-ID cannot prevent duplicate delivery. Reconcile against provider records before retrying after an uncertain outcome.

The browser requests newline-delimited JSON. Administrator acceptance unlocks the result immediately. The final event reports the visitor copy independently. A signed receipt allows a customer retry without a second brief. JSON callers receive both flags in a single response. Acceptance by the provider does not guarantee inbox delivery.

The first acceptance received by a browser triggers a POST to /api/submit/conversion with the canonical ID and a signed ticket. This endpoint checks the administrator receipt and grants one reporter per reference atomically in Redis. A lost submission acknowledgement can be recovered by retrying within the 24-hour window. A failed analytics request retries independently. A lost grant response or a closed browser after a grant can lead to an undercount. Retain event_id at the destination for reconciliation. Preview deployments cannot claim conversions.

## Recommendation review

The six stages are business, goals, services, working arrangement and budgets, preview and contact details. Conditional service pages stay ordered. Discovery details are optional. The primary objective and context score services with a stable tie-break. Try ?package=launch&support=marketing. Marketing management belongs to the recurring scope. Strategy or campaign set-up can justify Growth. Integrated systems plus a website and initial campaign work can justify Stratospheric. Full Partnership requires three recurring workstreams.

Budget bands include the lower limit and exclude the next boundary. A typed amount is an inclusive ceiling. lib/first-phase.ts provides a small deliverable for each service. For unpriced work, the lowest band prompts a limited scope. The two lowest bands prompt this for Stratospheric and Full Partnership. An exact budget with no approved rate prompts a separately costed first step without inferring affordability. None of these suggestions guarantees a fee.

The pre-contact preview shows ranked work, a suggested sequence, selected budget bands, separate project and monthly scope, timing and any conflicts. Editing an answer returns directly to review once all active required fields are valid. Cancelling restores the previous answers. The revised preview is expandable on the review screen.

## Production readiness checklist

- [ ] **Privacy** — Confirm https://liftbrandworks.com/privacy opens without a contributor login before public launch. Check the contact address on the policy page.

- [ ] **Redis** — Verify the shared REST store, EVAL support for two keys, expiry, persistence, capacity and a stable secret across workers. Exercise throttling, duplicate handling, lease expiry and outage recovery in isolation. Confirm the 24-hour retention policy.
- [ ] **Email** — Verify the studio inbox, sender domain and reply-to addresses. Test both messages with a controlled recipient after authorisation. Confirm rejection handling, visitor-only retry and reconciliation of ambiguous SMTP sends.
- [ ] **Squarespace** — On an authorised staging page check the final iframe domain, frame policy, campaign parameters, mobile scrolling, resizing and both home and contact placements before publication.
- [ ] **Conversion** — Verify consent and one generate_lead event with the canonical event_id in the parent for embeds or directly for standalone. Check two sessions and a visitor retry. Reconcile accepted enquiries against the analytics destination.
- [ ] **Commercial** — Confirm monthly scope and rates, individual fees, bespoke packages, USD bands and tariffs, Squarespace eligibility and the booking destination before enabling any new rates or links.

## Squarespace conversion script

The site header requests `https://lift-project-planner.vercel.app/planner-tracking.js` site-wide. Keep `public/planner-tracking.js` in the deployed Git tree. The existing Squarespace header handles consent defaults and updates. The bridge uses its Google tag only on the production home and contact routes with both performance and marketing accepted. It never sets consent or creates another page view.

On Contact, the current `lift-project-planner` iframe posts `project-planner:submitted` with its canonical `id` after the server grants the accepted lead claim. The embed already pushes `generate_lead`. The bridge separately reports the existing Google Ads “Planner enquiry accepted” action using the same ID as the transaction ID. Do not add a second Ads trigger for that action. Pending IDs stay in memory for up to 30 minutes on the current page. No form answers are passed to Ads. Verify the script URL returns JavaScript after releases. Use isolated tests for event behaviour and confirm attribution only with genuine consented enquiries.
