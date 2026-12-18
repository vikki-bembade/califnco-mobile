# Make Custom App OAuth specification — Instagram Login

## Status and scope

This is a credential-free build specification for a **private** Make Custom App. It is not an exported blueprint and it does not mean a Make app or connection has been created, connected, or verified. The account owner must complete the Meta and Make UI steps below. Keep every Instagram posting scenario inactive until the connection is verified and the owner separately approves end-to-end posting tests.

Use only Make Custom Apps on Make Free and Meta's Instagram API with Instagram Login. Do not add a vault, token proxy, server, Data Store, or other service. Make's Free plan currently lists Custom Apps as included; it also has a 1,000-credit monthly allowance, two active scenarios, and a 15-minute minimum interval. The daily read-only connection preflight is one extra module action per day. Never buy credits, enable billing, or use paid fallbacks. [Make pricing](https://www.make.com/pricing)

## Token handling

Meta Instagram Login returns an authorization code, then a short-lived access token, then a long-lived access token. The long-lived token lasts 60 days. A still-valid long-lived token can be refreshed once it is at least 24 hours old; a successful refresh returns a replacement long-lived access token and a new expiry. Meta does **not** return a separate `refresh_token` in this flow. If the access token expires, is revoked, or loses required permissions, the owner must authorize the account again. [Meta Business Login and token documentation](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login)

Store only these values in the Make OAuth connection:

- Connection parameters: `clientId` (text) and `clientSecret` (password field). Enter them in Make's connection UI; do not put their values in this repository or app definition.
- Connection data: `accessToken`, `expires`, and the non-secret Instagram user ID returned by Meta.
- Do not create a `refreshToken` field. There is no refresh token to store.

The short-lived token and authorization code exist only as temporary values while the OAuth connection is being created. The refreshed token is written by Make's OAuth connection refresh handler directly into connection data; it must never be an output of an Instagram module.

## Custom App connection configuration

Create a private Custom App in Make and add one OAuth 2.0 authorization-code connection. Use Make's `oauth.makeRedirectUri` callback (`https://www.make.com/oauth/cb/app`) and register that exact redirect URI in Meta Business Login settings.

Configure the OAuth communication using these request stages:

1. **Authorize:** `GET https://www.instagram.com/oauth/authorize`. Send `client_id={{parameters.clientId}}`, `redirect_uri={{oauth.makeRedirectUri}}`, `response_type=code`, and the requested scopes `instagram_business_basic,instagram_business_content_publish`. Capture the returned `code` in Make's temporary OAuth data only. Do not copy it into a scenario output or log.
2. **Code exchange:** `POST https://api.instagram.com/oauth/access_token` as `multipart/form-data`, with `client_id`, `client_secret`, `grant_type=authorization_code`, `redirect_uri`, and the temporary code. From Meta's documented response, capture the first `data` item’s `access_token` and `user_id` into temporary OAuth data. Make IML arrays are one-based, so the first item is `body.data[1]`.
3. **Long-lived exchange:** `GET https://graph.instagram.com/access_token`, with query parameters `grant_type=ig_exchange_token`, `client_secret`, and the temporary short-lived `access_token`. Save only the returned `body.access_token` as connection `response.data.accessToken`, the expiry as `response.data.expires={{addSeconds(now, body.expires_in)}}`, and the non-secret Instagram user ID as connection metadata/data. Use Make's OAuth token request array to run the two exchanges sequentially and pass the short-lived value through temporary data.
4. **Automatic refresh:** define the OAuth `refresh` request with condition `{{data.expires < addDays(now, 7)}}`. Call `GET https://graph.instagram.com/refresh_access_token` with `grant_type=ig_refresh_token` and `access_token={{data.accessToken}}`. On success, replace `response.data.accessToken` and `response.data.expires` from Meta's response. Never return `body.access_token` from a scenario module.
5. **Connection verification (`info`):** make a read-only `GET https://graph.instagram.com/me` request for `user_id,username`, authenticated using the stored connection token. Return only the account ID/username as connection metadata. Do not return the token.

Make Custom Apps supports multi-request OAuth communication and persists `response.data` to a connection; its OAuth refresh condition is evaluated when a module is about to use that connection. Use a seven-day expiry buffer, and include a read-only `Get Instagram account` preflight module at the start of **every** daily run so refresh is evaluated even if the Queue has no post. Do not rely on a run after expiration to recover a token. [Make Custom App OAuth docs](https://developers.make.com/custom-apps-documentation/app-components/connections/oauth2)

## Meta API modules that must use this connection

Build these modules inside the same private Custom App. The connection is not available to the generic Make HTTP app. Use `https://graph.instagram.com` with the configured Meta API version and the custom connection for every call:

1. `Get Instagram account` — read-only account metadata preflight. Run daily before queue branching to trigger the connection refresh check.
2. `Create media container` — `POST /{ig-user-id}/media`; accept the public JPEG URL, caption, and the existing specification's AI disclosure field if required by the selected Meta API version. Output only the container ID.
3. `Get container status` — `GET /{container-id}?fields=status_code`; output only status and ID.
4. `Publish container` — `POST /{ig-user-id}/media_publish` with `creation_id`; output only the published media ID.

Use a shared base authorization configuration. If Meta requests `access_token` as a query parameter, map it from `connection.accessToken` in the Custom App request `qs`, never from a scenario field. Do not place a token directly into a URL string. Each module must expose only non-secret identifiers/status values required by the scenario. Do not retry `Publish container` after an ambiguous result; preserve the existing `PUBLISHING`/`UNCERTAIN` safeguards.

## Required redaction and execution-history controls

Add Make Custom App `log.sanitize` rules to the relevant authorization, token, refresh, account-info, and API module communication. At minimum sanitize:

- OAuth redirect response authorization `code`.
- `request.body.code` and `request.body.client_secret` for the authorization-code exchange.
- `request.qs.client_secret` and `request.qs.access_token` for the long-lived exchange.
- `request.qs.access_token` and `response.body.access_token` for refresh.
- `request.qs.access_token` for Meta API calls (or `request.headers.authorization` if that auth form is used).
- Response token paths, including the entire token response body if needed to guarantee the token is omitted.

Use generic static error messages for connection and module failures. Do not interpolate Meta response bodies, request URLs, headers, codes, tokens, or secrets into the Make error message or module output. Set scenario **Keep data confidential = Yes**; Make then retains run status/metadata but not module payloads. Keep the existing one-row-per-date Google Sheets log for non-secret operational outcomes. Never turn confidentiality off to debug an authorization issue. [Make sanitization requirements](https://developers.make.com/custom-apps-documentation/component-blocks/api/making-requests) | [Keep data confidential](https://help.make.com/scenario-settings)

Before any production connection is used, inspect the Custom App's sanitized DevTool/request logs and scenario history with a test authorization if available. Confirm that no code, App Secret, short/long-lived token, Authorization header, or image payload appears. If a required path cannot be reliably redacted, stop; do not connect the real account. Make's confidentiality setting does not replace sanitization in the Custom App's own request logs.

## Manual setup required — stop here until completed

1. In Meta for Developers, open/create the app intended for this Instagram workflow. Add/configure Instagram API with Instagram Login and Business Login. Register `https://www.make.com/oauth/cb/app` as an exact OAuth redirect URI. Request only `instagram_business_basic` and `instagram_business_content_publish`.
2. Confirm the Instagram account is Professional. Add the account as an app role/tester if Meta requires it while the app is in Development mode. Complete App Review/Advanced Access only if the account/app use case requires it; do not grant unrelated permissions.
3. In Make Free, open **Custom Apps**, create a private app, and add the OAuth connection using the configuration above. Enter the Meta App ID and App Secret directly in the connection form; mark the secret as a password parameter. Do not paste credentials into module fields, this file, a blueprint, or Google Sheets.
4. Add the sanitization paths before authorizing. Use Make's test/DevTool view to verify redaction before using a real account. If redaction cannot be demonstrated, stop and do not authorize the real account.
5. Create the connection and complete the Meta consent window. Run only the read-only connection verification, confirm the expected account metadata, and inspect sanitized logs. Do not create a public post and do not activate any posting scenario.
6. Return to the project only after the connection is configured and verified. End-to-end workflow testing and public posting still require a separate explicit authorization.

## What remains unverified

The docs support Make Custom App OAuth refresh, but this project has not configured a Make app/connection or called Meta with the Califnco account. The response mapping, Make account feature availability, Meta app access level, current account permissions, and redaction behavior must be verified manually before claiming the connection works. No credentials or tokens have been requested or handled here.
