const crypto = require("crypto");

/**
 * Generate a random 64-character hex OAuth state token.
 */
function generateState() {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Compare query and cookie OAuth state values using constant-time comparison.
 */
function verifyState(queryState, cookieState) {
  if (
    typeof queryState !== "string" ||
    typeof cookieState !== "string" ||
    queryState.length === 0 ||
    cookieState.length === 0
  ) {
    return false;
  }

  const queryBuf = Buffer.from(queryState, "utf8");
  const cookieBuf = Buffer.from(cookieState, "utf8");
  if (queryBuf.length !== cookieBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(queryBuf, cookieBuf);
}

module.exports = { generateState, verifyState };
