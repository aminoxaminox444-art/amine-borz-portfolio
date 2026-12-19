import test from "node:test";
import assert from "node:assert/strict";
import worker from "./borz-ai-worker.js";

const ORIGIN = "https://aminoxaminox444-art.github.io";
const URL = "https://borz-ai.test/";
const db = () => ({
  calls: [],
  prepare(sql) {
    this.calls.push(sql);
    return {
      bind: (...values) => ({
        run: async () => ({ meta: { changes: 1 }, values }),
        all: async () => ({ results: [] })
      }),
      all: async () => ({ results: [] })
    };
  }
});
const env = (extra = {}) => ({
  BORZ_API_LIMITER: { limit: async () => ({ success: true }) },
  BORZ_CONTACTS: db(),
  GEMINI_API_KEY: "test-key-not-real",
  BORZ_ADMIN_TOKEN: "test-admin-token-not-real",
  ...extra
});
const request = (body, extra = {}) => {
  const method = extra.method || "POST";
  const init = {
    method,
    headers: { Origin: ORIGIN, "Content-Type": "application/json", ...(extra.headers || {}) }
  };
  // Do not include a body property at all for GET/HEAD: Node's Request rejects it.
  if (!["GET", "HEAD"].includes(method)) {
    init.body = extra.rawBody ?? JSON.stringify(body ?? {});
  }
  return new Request(URL, init);
};

test("OPTIONS preflight", async () => {
  const r = await worker.fetch(new Request(URL, { method: "OPTIONS", headers: { Origin: ORIGIN } }), {});
  assert.equal(r.status, 204);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), ORIGIN);
});
test("rejects unapproved Origin", async () => {
  assert.equal((await worker.fetch(request({}, { headers: { Origin: "https://evil.example" } }), env())).status, 403);
});
test("rejects non-POST", async () => {
  assert.equal((await worker.fetch(request({}, { method: "GET" }), env())).status, 405);
});
test("fails closed without rate-limit binding", async () => {
  assert.equal((await worker.fetch(request({ action: "chat" }), env({ BORZ_API_LIMITER: undefined }))).status, 503);
});
test("returns 429 when rate limit is exceeded", async () => {
  const r = await worker.fetch(request({ action: "chat" }), env({ BORZ_API_LIMITER: { limit: async () => ({ success: false }) } }));
  assert.equal(r.status, 429);
  assert.equal(r.headers.get("Retry-After"), "60");
});
test("rejects non-JSON content type", async () => {
  assert.equal((await worker.fetch(request({}, { headers: { "Content-Type": "text/plain" } }), env())).status, 415);
});
test("rejects malformed JSON", async () => {
  assert.equal((await worker.fetch(request(null, { rawBody: "{" }), env())).status, 400);
});
test("rejects invalid contact fields", async () => {
  assert.equal((await worker.fetch(request({ action: "contact", name: "A", email: "bad", message: "short" }), env())).status, 400);
});
test("stores valid contact request", async () => {
  const e = env();
  const r = await worker.fetch(request({ action: "contact", name: "Test Visitor", email: "visitor@example.com", message: "Please contact me about a project." }), e);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).success, true);
  assert.ok(e.BORZ_CONTACTS.calls.some(sql => sql.includes("INSERT INTO contact_requests")));
});
test("rejects admin without bearer token", async () => {
  assert.equal((await worker.fetch(request({ action: "admin_list" }), env())).status, 401);
});
test("allows authenticated admin list", async () => {
  const r = await worker.fetch(request({ action: "admin_list" }, { headers: { Authorization: "Bearer test-admin-token-not-real" } }), env());
  assert.equal(r.status, 200);
  assert.equal((await r.json()).success, true);
});
test("rejects unknown actions", async () => {
  assert.equal((await worker.fetch(request({ action: "delete_everything" }), env())).status, 400);
});
test("rejects malformed chat sequence", async () => {
  assert.equal((await worker.fetch(request({ action: "chat", messages: [{ role: "model", text: "not a user turn" }] }), env())).status, 400);
});
test("returns a chat reply when Gemini responds successfully", async t => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Hello from test model." }] } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
  t.after(() => { globalThis.fetch = original; });
  const r = await worker.fetch(request({ action: "chat", messages: [{ role: "user", text: "Hello" }] }), env());
  assert.equal(r.status, 200);
  assert.equal((await r.json()).reply, "Hello from test model.");
});
