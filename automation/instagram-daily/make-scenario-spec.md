# Make scenario build specification

This is a UI build specification, not an importable blueprint. Do not export a blueprint containing credentials. The Make Custom App OAuth design is documented in [make-custom-app-oauth-spec.md](make-custom-app-oauth-spec.md). No accounts are connected, no OAuth connection has been configured or verified, and no Make scenario is active.

## Required before building

**Connection setup is a manual gate.** The approved token lifecycle is a private Make Custom App OAuth 2.0 connection using Meta Instagram Login. The Custom App performs the code exchange, short-lived-to-long-lived exchange, and token refresh, persisting the current access token and expiry only in Make's OAuth connection. Meta does not return a separate refresh token. The exact app connection and Meta API module configuration is in [make-custom-app-oauth-spec.md](make-custom-app-oauth-spec.md). Until the account owner completes and verifies that setup, do not build/activate posting modules or send any public Instagram post.

## Scenario settings and schedule

Use one Make Free scenario with three daily schedule times in the Make organization timezone Asia/Kolkata:

- 09:00 IST: create that date's execution log, claim the unique queue row, generate image/caption, upload to Cloudinary, and create a Meta media container.
- 09:15 IST: read today's execution log; if status is CONTAINER_PENDING, make one status request. Publish only if Meta returns FINISHED.
- 09:30 IST: if the same log row remains CONTAINER_PENDING, make one final status request and publish only if it returns FINISHED. If still IN_PROGRESS, end as FAILED_CONTAINER_NOT_READY. Do not use Sleep or poll loops.

The 15-minute gaps meet the Make Free minimum interval. Each run is a separate execution with the five-minute maximum. Phase 1 uses explicit HTTP timeouts below with an approximately four-minute request budget. Phase 2 has at most one Meta status GET plus Sheets checkpoints and publish. If a run approaches its five-minute limit, stop before a mutating Meta request and leave a recoverable state. Do not put a five-minute wait inside an execution.

Enable Process data in order and Keep data confidential. Disable Store incomplete executions. Disable automatic retries for all mutating requests, especially media_publish. Router/filter operations do not count as credits; every module operation and scheduled check consumes credits. Do not manually replay an incomplete execution.

## Credentials and connections

Create the following Make connections using credential fields only:

- Cloudflare: Bearer API token in an HTTP API-key credential restricted to api.cloudflare.com.
- Gemini: API key in the x-goog-api-key header credential.
- Cloudinary: HTTP Basic credential with API key as username and API secret as password.
- Meta: create a private Make Custom App OAuth 2.0 connection per [make-custom-app-oauth-spec.md](make-custom-app-oauth-spec.md). Store App Secret only in the connection's password parameter; persist the current `accessToken` and `expires` only in connection data. No refresh token is returned by Meta's Instagram Login flow. All Instagram API operations must use that Custom App's modules so they share the managed connection; do not use a generic HTTP module with a manually mapped token. Never map a token into module outputs, Sheets, a Data Store, source, CSV, exported blueprint, error message, or log.
- Google Sheets: Make's Google Sheets OAuth connection.

The Meta Custom App and OAuth connection are not configured or verified here. The account owner must configure the Meta redirect URI and permissions, create the private Custom App and connection, grant consent, and verify the connection metadata. Make must sanitize the OAuth code, App Secret, access tokens, and response bodies in all connection and module request logs. Enable Keep data confidential in the eventual scenario. See the companion OAuth specification for the exact settings and manual sequence. Do not activate any Instagram publishing module during setup.

## Sheet schema and invariants

Use the Queue and ExecutionLog headers exactly as in the CSV templates.

- scheduled_on_ist is required and is an ISO date (YYYY-MM-DD) for the exact intended Instagram posting day in Asia/Kolkata.
- logical_post_key is exactly scheduled_on_ist, with no product ID and no UTC conversion. It is the single global one-post-per-day key. Queue selection requires scheduled_on_ist=today in Asia/Kolkata. Do not catch up old dates automatically.
- There must be one product row per scheduled date. Set the Queue search limit to one and use row order as priority. If duplicate date rows exist, only the first is eligible and the remainder stay unposted until an owner assigns a new date. The daily ExecutionLog key prevents a second date-level post.
- run_id is stable for the date, for example IG-YYYY-MM-DD. run_started_at_ist is written once at the first 09:00 run to both Queue and ExecutionLog and is retained by 09:15/09:30.
- Create exactly one ExecutionLog row per logical daily posting job (scheduled date), even though that job spans three separate Make executions. Update that same row; do not append stage rows. NO_PRODUCT and failures also receive one row for that date.
- The log row is created before image generation. If an earlier status is STARTED or IN_PROGRESS, treat it as interrupted before container creation and mark it FAILED_INTERRUPTED. If any previous date is PUBLISHING, UNCERTAIN, or CONTAINER_PENDING, query its saved container once. Reconcile only if Meta confirms PUBLISHED; otherwise keep it blocked for manual inspection. In every case, block creation for the current date and require the owner to reschedule today's Queue row after resolving the older date. Never reuse a date key or publish a new item while an earlier result is unresolved.
- Make Sheets the durable state for idempotency and execution outcomes. Do not use a Make Data Store for credentials or workflow state.

## 09:00 phase 1 — generate and create container

Modules below are in order. Use Google Sheets modules for row search/add/update, HTTP v4 for Cloudflare/Gemini/Cloudinary, and only the private Custom App modules for Instagram API calls.

1. **Schedule trigger** at 09:00 Asia/Kolkata.
2. **Search today's ExecutionLog** by logical_post_key=today. If a row exists, stop without creating another phase 1; let 09:15/09:30 or recovery rules handle it.
3. **Create the date's ExecutionLog row** with status=STARTED, step=TOKEN_PREFLIGHT, logical_post_key=today, scheduled_on_ist=today, run_started_at_ist=now in Asia/Kolkata, run_id=IG-YYYY-MM-DD, and product_id blank. This row reserves the date before contacting Meta.
4. **Get Instagram account preflight**: call the Custom App's read-only `Get Instagram account` module. This triggers the OAuth connection refresh check, even if no Queue item exists. If it fails, update this same ExecutionLog row to FAILED_META_AUTH with a generic error class; do not continue. If the Sheet write cannot be confirmed, stop.
5. **Search unresolved earlier ExecutionLog rows** with STARTED, IN_PROGRESS, PUBLISHING, UNCERTAIN, or CONTAINER_PENDING. For STARTED/IN_PROGRESS, mark the earlier run FAILED_INTERRUPTED. For PUBLISHING/UNCERTAIN/CONTAINER_PENDING, query the saved container once and reconcile only if Meta confirms PUBLISHED. In all cases, set today's row to BLOCKED_PRIOR_RUN and stop; if the earlier item is resolved, the operator must reschedule today's product to a new date.
6. **Search Queue** for status=READY and scheduled_on_ist=today, with result limit=1. If no product exists, update today's ExecutionLog row to NO_PRODUCT and finish. The sheet must contain one intended product row per date; any additional same-date rows stay unposted and require owner rescheduling.
7. **Claim Queue row**: update status=IN_PROGRESS, logical_post_key, run_id, and run_started_at_ist. Update the existing ExecutionLog row with product_id and step=CLAIM. Stop if either Sheet write fails.
8. **Fetch reference image**: use the actual product image URL from Queue; request a Cloudinary c_limit,w_511,h_511,f_jpg transformation and download as binary JPEG. Keep aspect ratio; reject non-image responses, missing images, and any file over 2 MiB. This conservative cap, together with the generated-image cap below, keeps estimated image transfer near 300 MiB per 31 fully successful dates (source in/out plus Base64 output/upload), leaving transfer headroom under Make Free's 512 MB monthly allowance. Monitor actual transfer use; oversized files fail closed.
9. **Generate product image**: HTTP POST to Cloudflare Workers AI model @cf/black-forest-labs/flux-2-klein-4b using multipart/form-data, with prompt, width=1024, height=1024, and binary input_image_0. Set the HTTP timeout to at most 90 seconds. The prompt must preserve the purifier's silhouette, color, brand, labels, and controls; change the setting/background only; add no text, claims, or specifications. Do not retry quota/capacity/authorization errors.
10. **Route and label the output**:
   - The model returns JSON result.image as Base64 bytes only: there is no data-URI prefix and no declared MIME type.
   - Route by Base64 signature. Prefix iVBORw0KGgo means PNG; prefix /9j/ means JPEG. Any other prefix fails closed as UNSUPPORTED_IMAGE_SIGNATURE.
   - In the PNG route, set data_uri to data:image/png;base64, followed immediately by result.image. In the JPEG route, set data_uri to data:image/jpeg;base64, followed immediately by result.image. Do not decode/re-encode or guess the MIME type.
   - Reject result.image strings longer than 2,796,204 Base64 characters (conservative decoded cap of 2 MiB). This stays below Make Free's 5 MB file limit and leaves transfer headroom. Do not save the Base64 or data URI in Sheets, variables beyond the current bundle, source, or exported blueprint. Keep data confidential enabled so execution history does not retain payloads.
11. **Generate caption**: HTTP call to Gemini Free generateContent, timeout at most 30 seconds. Send only product_name, brand_name, verified_product_facts, and optional cta. Require one caption with hashtags and no invented purifier facts or medical promises. If the chosen model is no longer Free-eligible or returns 403/429/quota error, fail this date; no paid fallback or retry.
12. **Check Cloudinary quota**: GET the authenticated /usage endpoint through its Basic credential. If the usage data is absent, stale, unparseable, or at least 90% of the shared 25-credit Free allowance, fail closed before upload. Cloudinary usage reporting is periodic and the limit is soft, so this is not a hard quota guarantee.
13. **Upload generated image**: send data_uri as the text value of the multipart form field file to Cloudinary image/upload, with public_id derived from the date key and format=jpg. Cloudinary accepts Base64 data URIs as upload sources; format=jpg converts the stored output synchronously. Set HTTP timeout at most 45 seconds. Require response format=jpg and a public HTTPS secure_url. Save the public URL, not image bytes/Base64, to Queue and ExecutionLog.
14. **Create Meta container**: use the Custom App's `Create media container` module from [make-custom-app-oauth-spec.md](make-custom-app-oauth-spec.md) to POST to `graph.instagram.com/<API_VERSION>/<IG_USER_ID>/media` with image_url=Cloudinary secure_url, caption, and is_ai_generated=true. Set the request timeout to at most 20 seconds. Do not auto-retry. If the response is clear and contains a container ID, save it and the image URL/caption to both Queue and the same ExecutionLog row with status=CONTAINER_PENDING. If container creation times out or returns an ambiguous result, do not create another container that day; set FAILED_CONTAINER_UNKNOWN and require manual review. There is no published post yet, so this is not PUBLISHING/UNCERTAIN.
15. **Phase 1 exit**: end after the container ID and CONTAINER_PENDING checkpoints are successfully written. Do not call media_publish in the 09:00 execution.

For phase 1, set the HTTP timeouts as above (reference 20 seconds, Cloudflare 90, Gemini 30, Cloudinary usage 15, upload 45, Meta create 20): maximum configured provider wait is 220 seconds, leaving 80 seconds for Sheet operations and scenario overhead under the five-minute cap. If a required response/checkpoint cannot complete in budget, stop, write a failure where possible, and do not publish.

## 09:15 and 09:30 phase 2 — bounded readiness and publish

Each scheduled phase 2 run is a separate short execution. Do not Sleep, loop, or wait five minutes in one run.

1. **Schedule trigger** at 09:15 and 09:30 Asia/Kolkata.
2. **Search today's ExecutionLog** by logical_post_key=today. If no row exists, create a single row with status=FAILED_PHASE1_NO_LOG and finish. If status is STARTED or IN_PROGRESS, update Queue and ExecutionLog to FAILED_INTERRUPTED and finish. If status is PUBLISHING or UNCERTAIN, make one read-only GET for its saved container: if Meta confirms PUBLISHED, update both Sheet rows to PUBLISHED; otherwise set/leave UNCERTAIN and require manual profile/container inspection. Never call media_publish on this route. If status begins with FAILED, or is PUBLISHED, NO_PRODUCT, or BLOCKED_PRIOR_RUN, do not publish.
3. Continue only if the row is CONTAINER_PENDING and has a saved Meta container ID. Use the Custom App's `Get container status` module to call GET `graph.instagram.com/<API_VERSION>/<CONTAINER_ID>?fields=status_code` once, with timeout at most 15 seconds. If the row is PUBLISHING or UNCERTAIN, the reconciliation route in step 2 applies; if it is any other non-pending state, finish without publishing.
4. If status_code=FINISHED, write Queue and ExecutionLog status=PUBLISHING, publish_attempt_id, container ID, caption, and checkpoint time before calling media_publish. If either checkpoint write fails, do not publish.
5. Use the Custom App's `Publish container` module to make exactly one POST to `graph.instagram.com/<API_VERSION>/<IG_USER_ID>/media_publish` with creation_id=<container ID>, timeout at most 20 seconds. Disable retries/replay for this request.
6. Clear success with a media ID: update Queue and the same ExecutionLog row to PUBLISHED with media ID and run_finished_at_ist.
7. Network timeout, interruption, invalid response, or any ambiguous result after media_publish may have reached Meta: write UNCERTAIN to both Queue and ExecutionLog when Sheets is reachable. If one write fails, keep the other durable checkpoint; the next run treats either PUBLISHING or UNCERTAIN as requiring reconciliation. Never retry media_publish. On a later scheduled run, query the saved container; only Meta status PUBLISHED permits reconciliation to PUBLISHED. If status cannot prove publication, keep it UNCERTAIN and require manual inspection of the Instagram profile/container.
8. If status_code=IN_PROGRESS at 09:15, retain CONTAINER_PENDING and the step/poll timestamp in the existing log row; do not call media_publish. At 09:30, make the one final status request. If still IN_PROGRESS, mark Queue and ExecutionLog FAILED_CONTAINER_NOT_READY and require manual review. If status_code=ERROR or EXPIRED, mark both rows FAILED and stop.
9. If the container is ready at 09:15 and posts successfully, the 09:30 run sees PUBLISHED and exits without another post.

A prior PUBLISHING/UNCERTAIN record can be reconciled by the Custom App's read-only `Get container status` module and updates to both Queue and ExecutionLog. Recovery never calls media_publish again. If an outcome remains ambiguous, stop current-date processing and require manual inspection. Do not reuse that scheduled date key.

## One-row logging and Make history

ExecutionLog has one row per logical daily posting job (scheduled date), spanning the 09:00, 09:15, and 09:30 Make executions. Create it as STARTED before provider calls; update it in place at container creation, PUBLISHING, and final outcome. Module error handlers must update that same row with status=FAILED, the failing step, provider error code/message, and run_finished_at_ist when Sheets is reachable. For errors after the PUBLISHING checkpoint, record/leave UNCERTAIN rather than FAILED. If a Sheets API write fails before publication, stop. If a terminal write fails after PUBLISHING, leave the prewritten PUBLISHING checkpoint so the next run can reconcile.

Enable Keep data confidential: Make history retains run occurrence/status and technical metadata but hides module input/output payloads. Free history lasts seven days. Treat Make history only as short-lived troubleshooting metadata; never depend on it as the business outcome log and never disable confidentiality to inspect a token or Base64 image. Google Sheets is authoritative whenever its API is available. A total Sheets outage before a row/checkpoint can be written is an unavoidable exception and must block publishing.

## Make Free credits (estimate)

Assumptions: one module operation costs one credit; router/filter/error-handler control flow costs zero; each scheduled run costs one credit; each Sheets search/add/update, HTTP call, and individual status poll costs one. Verify counts in Make before activation. The account has 1,000 credits/month.

| Path/module actions | Credits |
| --- | ---: |
| 09:00 normal phase 1: schedule trigger; today-log search; log create; Instagram account preflight; prior-unresolved search; Queue search; Queue claim; reference download; Cloudflare generation; Gemini caption; Cloudinary usage; Cloudinary upload; Meta container create; Queue and ExecutionLog checkpoints | 15 |
| 09:15 phase 2 succeeds immediately: schedule trigger; log search; Meta status GET; Queue and log PUBLISHING checkpoints; Meta publish; Queue and log final writes | 8 |
| 09:30 no-op after 09:15 success: schedule trigger + log search | 2 |
| Normal post ready at first check (one date) | 24 |
| 09:15 says IN_PROGRESS: schedule + log search + status GET + log update | 4 |
| 09:30 then succeeds: schedule + log search + status GET + two PUBLISHING checkpoints + publish + two final writes | 8 |
| Normal post ready at second check (one date) | 26 |
| 31 successful posting dates, including one daily Instagram account preflight | 775-837 |
| No automatic retries for AI calls, Cloudinary upload, container creation, or media_publish | 0 retry credits; errors are logged and stop that date |
| Same-date manual replay blocked by key: 09:00 run reads/log guards; 09:15/09:30 checks only existing status | about 2-4 per replay; never repeats a POST |
| Prior unresolved recovery: existing daily preflight searches + one Meta status GET + Queue/log updates; today's post is blocked | about 3 extra credits beyond normal preflight; exact count depends on recovery status |
| Failure after log creation: add up to two Sheet writes to record Queue and ExecutionLog failure | up to 2 extra credits per failure route |

At 25-27 credits/date, a 31-day month uses about 775-837 credits, leaving 163-225 credits for failures/recovery. This is a narrow operational budget, not a guarantee: duplicate Queue bundles, repeated recovery, Make module billing changes, or provider errors can raise usage. If Make usage is close to 1,000, stop processing; do not buy credits, enable paid fallback, or upgrade.

## Error and quota policy

- Any provider quota, billing, authorization, validation, or file-size error fails closed. Never activate paid billing or a paid model.
- Do not retry mutating Meta calls. Do not retry Cloudinary upload after an ambiguous result; the deterministic public_id lets the owner inspect the asset, but the day's post remains blocked.
- Google Sheets must acknowledge the STARTED and PUBLISHING writes before downstream work/publish respectively.
- An ambiguous media_publish result is UNCERTAIN, never an automatic retry.
- A container not ready by the final bounded check is a failure requiring manual resolution; it is not published automatically.
- Make Free stops execution after the monthly credit allowance is exhausted. No workflow can log a missed run to Sheets when Make cannot execute. Review usage without enabling overage.

