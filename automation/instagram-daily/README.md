# Daily Instagram automation

This folder contains the documentation, CSV headers, and a Make Custom App OAuth setup specification for the approved Califnco Instagram workflow. It contains no credentials. The Make app and connection have not been created or verified, and no scenario is active.

## Assignment requirement

The assignment asks for one product post per day without manual posting, with an AI-generated image and AI-generated caption plus hashtags. It permits a stated zero-cost alternative if a suggested tool's free tier is unavailable. This plan uses the approved Make Free, Cloudflare Workers AI FLUX.2 Klein 4B, Gemini Free, Google Sheets, Cloudinary Free, and Meta Instagram API.

## Status and blockers

- The Make workflow is a build specification, not a deployed scenario.
- The workflow uses three daily schedule times in one Make scenario: 09:00, 09:15, and 09:30 Asia/Kolkata. The 09:00 run creates the date log, performs the read-only Instagram account preflight, then generates assets and creates a Meta container; the next two perform one bounded readiness check each and publish only if Meta reports FINISHED.
- The approved token-renewal design uses a private Make Custom App OAuth 2.0 connection with Meta Instagram Login. The Make connection stores the current access token and expiry; its refresh request replaces them before expiry. Meta does not return a separate refresh token in this flow. The Make app and OAuth connection are **not configured or verified yet** because Meta redirect setup and the initial account consent require manual account actions. See [make-custom-app-oauth-spec.md](make-custom-app-oauth-spec.md).
- Free tiers have no availability guarantees. Quota, account eligibility, provider latency, authorization, and platform policy can prevent a daily post.

## Manual setup still required

Complete the Meta and Make connection setup below manually. Keep the posting scenario inactive; this document update does not configure or verify a live OAuth connection.

### Make Free

1. Create/sign in to Make Free; do not add billing, buy credits, or enable automatic purchases.
2. Set the Make organization timezone to Asia/Kolkata. Review other scenarios first because the organization timezone can affect their schedules.
3. Create one Google Sheets connection and the spreadsheet tabs described below.
4. Create Make HTTP credential keychains/connections for Cloudflare, Gemini, and Cloudinary. Keep secrets in Make credentials, not scenario text, Sheets, CSVs, or Git.
5. Follow [make-custom-app-oauth-spec.md](make-custom-app-oauth-spec.md) to create a private Make Custom App and OAuth connection. Create the connection and verify its account metadata only after applying the log-sanitization checks. Do not create or activate the public-posting scenario yet.

Current Make Free limits listed by Make: 1,000 credits/month, two active scenarios, a 15-minute minimum interval, five minutes maximum execution time, 5 MB maximum file size, 512 MB monthly data transfer, and seven days of scenario history. The three daily schedule times are 15 minutes apart. The daily Instagram connection preflight adds one module action; the estimated normal use is 25-27 credits per posting date (775-837 credits in a 31-day month), leaving 163-225 credits for failures and recovery. The image caps in the scenario specification estimate near 300 MiB of image transfer over 31 successful dates, before small metadata and error/recovery traffic. Monitor actual credit and transfer usage; if usage approaches either free limit, stop future processing until the next allowance. Never buy credits or upgrade. [Make pricing and limits](https://www.make.com/pricing) | [Make scheduling](https://help.make.com/schedule-a-scenario) | [Make credits](https://help.make.com/credits)

### Cloudflare Workers AI

1. Create/sign in to Cloudflare without attaching billing.
2. Copy the account ID and create a Workers AI API token with the minimum required account permission.
3. Store the token in a Make HTTP API-key credential, restricted to the Cloudflare API origin.
4. Confirm the approved FLUX.2 Klein 4B model is available on the account's free allocation.

Workers AI Free currently includes 10,000 neurons/day. A quota error must end the run; no paid fallback is allowed. The model response contains result.image as a Base64 string and does not declare a MIME type. The exact decoding, format routing, and Cloudinary upload behavior are specified in make-scenario-spec.md. Reference images are sent as multipart binary and must be smaller than 512x512 pixels. [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) | [FLUX.2 Klein 4B model](https://developers.cloudflare.com/workers-ai/models/flux-2-klein-4b/) | [Cloudflare FLUX.2 API example](https://developers.cloudflare.com/changelog/post/2026-01-15-flux-2-klein-4b-workers-ai/)

### Gemini Free

1. Use Google AI Studio with a project explicitly eligible for Gemini API Free Tier.
2. Create an API key with Google Cloud billing disabled. Put it in a Make HTTP API-key credential, not in a URL or module text.
3. Select a model currently labelled Free in AI Studio and record its model ID as non-secret scenario configuration.

Free access and request/token quotas depend on model, project, and account. On 403, 429, or quota errors, fail the run and do not enable billing or switch to a paid model. Google may use free-tier inputs/outputs to improve its products, so provide only public verified product facts. [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) | [Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)

### Google Sheets

1. Create one spreadsheet with tabs named Queue and ExecutionLog.
2. Copy the header rows from products-queue-template.csv and execution-log-template.csv.
3. Enter one Queue row per intended posting date. scheduled_on_ist must be an ISO date (YYYY-MM-DD) in Asia/Kolkata. Use the real product image URL and verified public product facts.
4. Do not place any credential, access token, customer data, Base64 image, or authorization header in either tab.
5. Authorize Make's Google Sheets connection with the minimum requested access.

Google Sheets is the authoritative run record. One ExecutionLog row is created per logical daily posting job (scheduled date), even though Make has three separate executions that day; update that same row through completion and append no stage rows. If Sheets is unavailable before a required log/checkpoint write, stop before publishing. If Sheets is unavailable after the PUBLISHING checkpoint, that row remains the durable uncertainty marker for later reconciliation. If Sheets is unavailable before any row can be created, Make history provides only limited diagnostic metadata; no system can write an authoritative Sheet row while the Sheet API is unavailable. [Sheets API limits](https://developers.google.com/workspace/sheets/api/limits)

The existing mobile catalog reads active product imageUrl values from Firestore. Use those real images when preparing Queue rows. If the source image is not already hosted publicly on Cloudinary, upload it there once and use its public URL.

### Cloudinary Free

1. Create/sign in to Cloudinary Free. The current free offer is $0 and provides 25 credits shared across storage, transformations, and bandwidth over a rolling 30-day period; do not attach a payment method or activate paid features.
2. Store cloud name as non-secret configuration and the API key/API secret in a Make HTTP Basic credential.
3. Use the actual product image as the model reference and a Cloudinary c_limit,w_511,h_511 transformation so both dimensions are below 512 while preserving aspect ratio.
4. Before each generated-image upload, read the Cloudinary usage report. Fail closed if it is unavailable, stale/unparseable, or at least 90% of the 25-credit allowance. The usage report updates periodically and Cloudinary uses soft limits, so this check is a conservative guard, not a hard guarantee against usage elsewhere in the account.
5. Detect the Base64 image format using the signature rules in make-scenario-spec.md, prepend the matching data:image/png;base64, or data:image/jpeg;base64, prefix, and pass that data URI as Cloudinary's multipart file field. Request Cloudinary's synchronous JPEG conversion using format=jpg. Verify the response says jpg and use its public HTTPS secure_url for Meta.

Use a dedicated Cloudinary account for this workflow if possible; any other account usage shares its free allowance. [Cloudinary pricing](https://cloudinary.com/pricing) | [Upload API parameters](https://cloudinary.com/documentation/image_upload_api_reference) | [Usage API](https://cloudinary.com/documentation/admin_api)

### Meta / Instagram — Make Custom App OAuth connection

The approved publishing API is Meta's Instagram API. The current specification uses Instagram Login with the permissions instagram_business_basic and instagram_business_content_publish and host graph.instagram.com. The account must be a Professional account and the owner/admin must approve the app. Complete any required tester invitation or Meta permission/access review for this account. This Instagram Login path does not require switching to Facebook Login or a Facebook Page.

Meta's documented Instagram Login token sequence is:

1. In the Meta app, configure Business Login for Instagram, the exact HTTPS redirect URI, and the requested scopes. Send the owner through Meta's Business Login URL with client_id, redirect_uri, response_type=code, scope=instagram_business_basic,instagram_business_content_publish, and a unique state value. The owner grants consent; Meta returns a one-use authorization code valid for one hour to the redirect URI.
2. Exchange that code with POST https://api.instagram.com/oauth/access_token using client_id, client_secret, grant_type=authorization_code, redirect_uri, and code. This returns a short-lived token and Instagram-scoped user ID.
3. Exchange the short-lived token with GET https://graph.instagram.com/access_token using grant_type=ig_exchange_token, client_secret, and access_token. This returns the long-lived token, valid for 60 days.
4. A still-valid long-lived token that is at least 24 hours old can be refreshed with GET https://graph.instagram.com/refresh_access_token using grant_type=ig_refresh_token and access_token. The new token is valid for another 60 days. A token that expires before refresh must be reauthorized.
5. If access is revoked, permissions change, or the token expires, the account owner must repeat consent and the exchanges.

Make Custom Apps supports a custom OAuth 2.0 authorization, token exchange, and refresh request. Use that Make-native connection so the replacement token is written back to the connection, rather than returned to a scenario module. Keep App ID in a connection parameter and App Secret in a `password` connection parameter. Store `accessToken` and `expires` only in the OAuth connection's `data`; no separate Meta refresh token is returned. Keep all Meta calls that use this connection inside the private Custom App modules (a generic HTTP module cannot use the Custom App's connection). The connection/app are **not live-configured or verified yet**. Use the exact setup, fields, sanitization, and manual checklist in [make-custom-app-oauth-spec.md](make-custom-app-oauth-spec.md). [Meta Business Login and token flow](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login) | [Make Custom App OAuth 2.0](https://developers.make.com/custom-apps-documentation/app-components/connections/oauth2) | [Make sanitization](https://developers.make.com/custom-apps-documentation/component-blocks/api/making-requests)

For each scheduled date, the scenario must call the Custom App's read-only account preflight early. This makes Make evaluate the connection refresh condition even if the queue has no product to publish that day. The refresh block is set to refresh when expiry is within seven days; Meta requires the current long-lived token to remain valid and be at least 24 hours old. If it expires or is revoked before refresh, the owner must authorize again. [Meta token requirements](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login)

Meta requires a publicly reachable JPEG image when it fetches a post. The API flow creates a media container, checks status_code, and then calls media_publish. Instagram's documented API publishing limit is 100 posts per rolling 24-hour period; this workflow allows one scheduled date. [Meta content publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing)

## Workflow guarantees and limitations

- Queue rows use the actual public product image as FLUX.2 input_image_0. The prompt may alter background/style only. The model may still distort branding or product details; reference guidance cannot guarantee exact visual fidelity.
- Daily duplicate key is the scheduled Asia/Kolkata date itself: logical_post_key = YYYY-MM-DD from scheduled_on_ist. Queue and ExecutionLog must have at most one logical item for a date. A date key reserves the day after the initial log row is created, including when that day's attempt fails; rerunning that date cannot start a second post.
- ExecutionLog uses exactly one row per logical daily posting job (scheduled date), even though that job spans three Make executions. Update the row in place with the current step, final status, IDs, URLs, caption, and error; append no stage rows. Queue is the work item; ExecutionLog is the authoritative execution record.
- PUBLISHING is written to both Queue and ExecutionLog before media_publish. A timeout, interruption, or ambiguous response after that checkpoint becomes UNCERTAIN and is never retried automatically. A saved container may be queried. If Meta cannot confirm PUBLISHED, leave the record blocked for manual profile/container inspection.
- Meta status polling is split over the 09:15 and 09:30 runs, one read-only status check per execution. If still IN_PROGRESS after the second check, mark the row FAILED_CONTAINER_NOT_READY and require manual review; do not publish before FINISHED.
- Make Keep data confidential hides scenario payloads in its history; history still shows that an execution occurred. Make Free retains history for seven days, so it is troubleshooting metadata only, not the product/run record. Google Sheets remains authoritative when its API is available. [Make confidential data behavior](https://help.make.com/scenario-settings) | [Make history](https://help.make.com/scenario-history)

## Files

- make-scenario-spec.md: build order, three-run schedule, module configuration, credit estimate, and error handling.
- make-custom-app-oauth-spec.md: credential-free Make Custom App OAuth/refresh design, security controls, Meta requirements, and manual setup steps.
- products-queue-template.csv: Queue tab header.
- execution-log-template.csv: ExecutionLog tab header.

