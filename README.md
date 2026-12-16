# LIFT Brandworks growth planner

Next.js / React / TypeScript. The root route opens the introduction. The existing /embed and /?start=1 entry points open the questionnaire. See squarespace.html for the Code Block for the home and contact pages. Keep the iframe domain aligned with the deployment, and allow its section to grow with the iframe. Preserve the existing frame-ancestors policy.

## Development and tests

Use Node 24 and pnpm. Run pnpm install --frozen-lockfile and pnpm dev with PLANNER_SANDBOX=1 for local review. Run pnpm test for the flow, API, recommendations and mocked transports. Run pnpm build before pnpm test:browser (requires Google Chrome). The browser tests start a local sandbox on port 3198.

Vercel preview deployments always simulate both emails. The result page exposes both previews for the submitted answers and suppresses analytics. Use fictitious details. The contact CTA opens an email draft to the studio with the same reference as the enquiry.

## Configuration

- config/client-config.ts holds the catalogue, package inclusions, GBP and USD pricing, budget bands, and campaign fields. Empty price entries produce bespoke estimates. Empty budget bands allow visitors to enter their own amount.
- lib/flow.ts builds the ordered active question list and validates the same fields in the browser and API. lib/recommendation.ts makes a single package or individual recommendation and at most one monthly recommendation. No item prices are added to package totals.
- Use ?category=branding, ?category=marketing or ?category=ai. Combine IDs with commas. Use ?service=seo,agents for specific services from the catalogue, ?package=launch, growth or stratospheric for the corresponding defaults, or ?support=care, marketing or full for partnerships. All defaults are editable.
- The Squarespace snippet forwards campaign parameters and the host path. It validates the source and origin for project-planner:resize, project-planner:step and project-planner:submitted. Only the parent sends the embedded generate_lead event to dataLayer. Standalone sends it directly. Verify the tag manager mapping before going live.

## Email

Keep credentials server-side. Configure LEAD_EMAIL_TO and a verified LEAD_EMAIL_FROM with RESEND_API_KEY. Alternatively configure SMTP_HOST, SMTP_PORT (587 by default), SMTP_USER, SMTP_PASS and SMTP_FROM. Resend takes precedence. ADMIN_PASSWORD protects the legacy browser-only /admin history. New enquiries do not use localStorage.

API success requires both provider acceptances. Delivery to a mailbox is not guaranteed by provider acceptance. Retries reuse the original ID, per-message Resend keys, stable SMTP Message-IDs, an in-process lock and a signed receipt after a partial response. For SMTP on multiple workers, configure KV_REST_API_URL and KV_REST_API_TOKEN for a Redis REST store supporting SET NX EX, GET and DEL. It holds locks for 90 seconds and hashed receipts for 24 hours. Plain SMTP cannot guarantee exactly-once delivery across a crash or lost provider acknowledgement. Prefer Resend for this deployment.

## Review before release

Package details were checked against the signed-in Squarespace Services page. Confirm proposed monthly prices, any individual and USD rates, the reach of the Squarespace benefit, the direct conversation address and the production conversion mapping. Do not merge or publish until reviewed.
