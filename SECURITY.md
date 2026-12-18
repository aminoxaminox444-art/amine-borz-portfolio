# BORZ security setup

## What the audit log records

The Worker can record rejected Origin requests, failed admin authentication, successful admin dashboard authentication, admin contact-status changes, and unexpected Worker errors. The admin dashboard displays the newest 200 events.

Recorded fields are limited to timestamp, Cloudflare client IP, User-Agent, Cloudflare Ray ID, request path/method, action, HTTP status, and small non-secret event details. It must never store admin tokens, API keys, passwords, contact message bodies, or complete request payloads.

An IP address is not a verified real-world identity. VPNs, proxies, mobile carrier NAT, and shared networks can make attribution inaccurate. Use the records as security clues, not proof of who operated a device.

## Required setup after merging

Run these commands from the repository root. They change the Cloudflare Worker/D1 service, not just GitHub:

```powershell
npx wrangler d1 execute borz-ai-contacts --remote --file=workers/contact-schema.sql
npx wrangler secret put BORZ_ADMIN_TOKEN
npx wrangler deploy
```

When prompted for `BORZ_ADMIN_TOKEN`, enter a new long random secret (at least 32 random bytes). Do not put it in a source file, GitHub, chat, or the public website. Keep it in a password manager. The Worker already expects `GEMINI_API_KEY` as a Cloudflare secret too; do not put that key in the repository.

After deployment, open the portfolio's `admin.html` page and enter the admin token. Use **Security Log** to review events.

## Cloudflare rate limiting

The Worker now has a native Cloudflare Rate Limiting binding configured in `wrangler.jsonc`:
- Binding: `BORZ_API_LIMITER`
- Threshold: 10 requests per 60 seconds per client IP.
- Applied to API requests before Origin validation; CORS preflight requests are exempt.
- Requests over the threshold receive HTTP 429 with a short retry hint.

Cloudflare documents this binding as approximate and independently counted per Cloudflare location. It is useful abuse friction, not a strict global quota. A strict globally coordinated limit would require a Durable Object. The endpoint is currently exposed on `workers.dev`; a zone-level WAF rate-limiting rule is not the mechanism to rely on for that hostname.

The binding is configured in the proposed GitHub branch only. It becomes active on the deployed Worker only after the change is merged and deployed. Confirm the deployment includes `BORZ_API_LIMITER` before considering protection active.


## Important hardening

- Keep the admin token long and random (at least 32 random bytes) and rotate it if it may have been exposed.
- The Worker now requires JSON requests, caps request bodies, validates chat message count/size and rejects unknown actions.
- Configure Cloudflare rate limiting as described above; application-level input validation is not a substitute for edge rate limiting.
- Keep the D1 database private; expose event records only through the authenticated admin action.
- Review Cloudflare Worker logs and GitHub account security separately. A website audit log cannot tell you whether someone accessed your GitHub account.
- Delete old IP-bearing records periodically. For example, to retain roughly 30 days, run this against the remote D1 database:

```sql
DELETE FROM security_events
WHERE created_at < datetime('now', '-30 days');
```

- Do not use a decoy "secret file" containing real credentials. A public repository is readable by anyone; credentials belong in Cloudflare Worker Secrets.
