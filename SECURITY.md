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

## Important hardening

- Configure a Cloudflare rate-limiting/WAF rule for the Worker endpoint, especially repeated requests to admin actions and contact submissions. The audit log is detection, not a brute-force prevention system.
- Keep the D1 database private; expose event records only through the authenticated admin action.
- Review Cloudflare Worker logs and GitHub account security separately. A website audit log cannot tell you whether someone accessed your GitHub account.
- Delete old IP-bearing records periodically. For example, to retain roughly 30 days, run this against the remote D1 database:

```sql
DELETE FROM security_events
WHERE created_at < datetime('now', '-30 days');
```

- Do not use a decoy "secret file" containing real credentials. A public repository is readable by anyone; credentials belong in Cloudflare Worker Secrets.
