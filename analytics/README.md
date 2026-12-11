# Portfolio traffic

The existing Cloudflare Web Analytics property covers the GitHub Pages address. This Worker adds a private report for the combined portfolio, including its 3D workshop, and accepts events from the site origins listed in `wrangler.jsonc`.

Visitors can use the full site with traffic collection blocked. The public script honors Global Privacy Control and Do Not Track. It sends the page path, allowlisted source label, external referring hostname, and a small set of events. It omits full referrer URLs, query strings, sign-in data, and browser preferences. The server reads coarse location and IP from Cloudflare's edge metadata. IPs show a network and may be shared by several visitors.

## Activate the report

1. Authenticate Wrangler to the Cloudflare account that will own the report. Use the account's official sign-in.
2. Run Wrangler from this directory. Create a D1 database named `signal-and-self-traffic` and replace the placeholder ID in `wrangler.jsonc` with the returned database ID. Set `PORTFOLIO_ORIGINS` to the approved production address and any supported GitHub Pages address. Keep origins exact, without trailing slashes.
3. Apply migrations with `wrangler d1 migrations apply signal-and-self-traffic --remote`. Create the Worker with `wrangler deploy`, then store a high-entropy password with `wrangler secret put ANALYTICS_ADMIN_TOKEN`. The password remains a Worker secret.
4. Open the Worker's `/dashboard` and sign in as `owner`. Confirm it requires sign-in and displays an empty report. The owner may also use a Bearer token with `GET /v1/report` for JSON. Tokens belong in the Authorization header only.
5. Set the GitHub Actions variable `PORTFOLIO_ANALYTICS_ENDPOINT` to the HTTPS Worker URL ending in `/v1/event`. Package or redeploy the site. The variable is public and contains no credential. The static build uses the variable on the portfolio and workshop pages.
6. Visit the deployed cover with `?from=linkedin` and the workshop with `?from=github`, then open an exhibit. Check both traffic sources and the exhibit in the owner report.

Share the chosen portfolio URL with `?from=linkedin` on LinkedIn and `?from=github` on GitHub. The same tags work on workshop and project links. Additional labels include `resume`, `email`, `job-application`, and `qr`. Untagged links use the referring hostname when the browser supplies it. A private browser or app may omit its source.

## Retention

The private report displays up to 100 recent events from the past seven days. Hourly cleanup removes IPs from older active records and removes all visitor rows after 90 days. Set `RECORD_IP` to `false` to stop recording new IPs. Cloudflare's separate rolling D1 recovery window can retain past database states for seven days on the Free plan or 30 days on the Paid plan. Keep database access and the report password restricted. [Cloudflare D1 recovery](https://developers.cloudflare.com/d1/reference/time-travel/)

Run `node --test analytics/worker.test.mjs tools/qa/privacy.test.mjs` from the repository root to check event ingestion, owner access, retention, and the browser's privacy boundaries.
