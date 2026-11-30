const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { createLoginCodeStore } = require("../utils/loginCodes");
const { authCookieOptions } = require("../utils/authCookie");

describe("auth transport helpers", () => {
  it("issues a 64-char hex code and consumes it once for the userId", () => {
    let time = 1_000_000;
    const store = createLoginCodeStore({ ttlMs: 60_000, now: () => time });

    const code = store.issue("user-123");
    assert.match(code, /^[0-9a-f]{64}$/);

    assert.equal(store.consume(code), "user-123");
    assert.equal(store.consume(code), null);
  });

  it("returns null for an unknown code", () => {
    const store = createLoginCodeStore();
    assert.equal(store.consume("nonexistent"), null);
    assert.equal(store.consume(undefined), null);
  });

  it("returns null when a code is consumed after its TTL expires", () => {
    let time = 1_000_000;
    const store = createLoginCodeStore({ ttlMs: 60_000, now: () => time });

    const code = store.issue("user-456");
    time += 60_001;

    assert.equal(store.consume(code), null);
  });

  it("builds httpOnly authCookieOptions based on req.secure", () => {
    assert.deepEqual(authCookieOptions({ secure: true }), {
      httpOnly: true,
      path: "/",
      sameSite: "none",
      secure: true,
    });

    assert.deepEqual(authCookieOptions({ secure: false }), {
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      secure: false,
    });
  });
});
