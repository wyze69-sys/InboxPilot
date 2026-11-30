const crypto = require("crypto");

/**
 * Create an in-memory store for short-lived, single-use OAuth login exchange codes.
 */
function createLoginCodeStore({ ttlMs = 60000, now = Date.now } = {}) {
  const codes = new Map();

  function issue(userId) {
    const currentTime = now();
    for (const [key, entry] of codes.entries()) {
      if (currentTime >= entry.expiresAt) {
        codes.delete(key);
      }
    }

    const code = crypto.randomBytes(32).toString("hex");
    codes.set(code, {
      userId,
      expiresAt: currentTime + ttlMs,
    });
    return code;
  }

  function consume(code) {
    if (typeof code !== "string" || !codes.has(code)) {
      return null;
    }

    const entry = codes.get(code);
    codes.delete(code);

    if (now() >= entry.expiresAt) {
      return null;
    }

    return entry.userId;
  }

  return { issue, consume };
}

const loginCodes = createLoginCodeStore();

module.exports = { createLoginCodeStore, loginCodes };
