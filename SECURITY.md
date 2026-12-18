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

## Cloudflare rate limiting (required)

The Worker validates request content and limits chat payload size, but it does not implement a reliable distributed per-IP counter by itself. Do not rely on browser Origin checks as rate limiting: non-browser clients can forge or omit Origin.

In the Cloudflare dashboard, create a rate-limiting rule for the Worker route:
- Match the hostname `borz-ai.aminoxaminox444.workers.dev` and the Worker API path (currently the root path).
- Use the source IP as the counting characteristic.
- Start with a conservative limit such as 10 requests per minute per IP for the public endpoint, then tune after observing legitimate traffic.
- Apply a stricter rule for repeated admin authentication failures if your plan supports matching the JSON request body; otherwise rate-limit the entire endpoint and use a strong admin token.
- Configure a short mitigation period (for example, 60 seconds) and review false positives before tightening it.

Dashboard labels and available match fields vary by Cloudflare plan. Confirm the rule is active before considering rate limiting enabled. The audit log is detection, not a brute-force prevention system.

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
