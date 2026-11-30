const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { generateState, verifyState } = require("../utils/oauthState");
const { aiRateLimitKey } = require("../middleware/aiRateLimit");

describe("security helpers", () => {
  it("generateState returns distinct 64-character hex strings", () => {
    const first = generateState();
    const second = generateState();

    assert.match(first, /^[0-9a-f]{64}$/);
    assert.match(second, /^[0-9a-f]{64}$/);
    assert.notEqual(first, second);
  });

  it("verifyState accepts matching non-empty strings and rejects mismatches or missing/empty inputs", () => {
    const token = generateState();

    assert.equal(verifyState(token, token), true);
    assert.equal(verifyState("abc123", "abc123"), true);

    assert.equal(verifyState(token, generateState()), false);
    assert.equal(verifyState("abc", "abcd"), false);
    assert.equal(verifyState(undefined, token), false);
    assert.equal(verifyState(token, undefined), false);
    assert.equal(verifyState(null, token), false);
    assert.equal(verifyState(token, null), false);
    assert.equal(verifyState("", ""), false);
    assert.equal(verifyState("", token), false);
    assert.equal(verifyState(token, ""), false);
  });

  it("aiRateLimitKey returns String(req.user._id) when present and falls back to req.ip", () => {
    const objectIdLike = {
      toString() {
        return "507f1f77bcf86cd799439011";
      },
    };

    assert.equal(
      aiRateLimitKey({ user: { _id: objectIdLike }, ip: "127.0.0.1" }),
      "507f1f77bcf86cd799439011"
    );
    assert.equal(aiRateLimitKey({ ip: "203.0.113.10" }), "203.0.113.10");
  });
});
