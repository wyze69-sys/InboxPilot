const { rateLimit } = require("express-rate-limit");

/**
 * Derive a rate-limit bucket key per authenticated user, falling back to IP.
 */
function aiRateLimitKey(req) {
  if (req && req.user && req.user._id !== undefined && req.user._id !== null) {
    return String(req.user._id);
  }
  return req?.ip;
}

const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  keyGenerator: aiRateLimitKey,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { keyGeneratorIpFallback: false },
  handler: (req, res) => {
    res
      .status(429)
      .json({ error: "Too many AI requests. Please wait a few minutes and try again." });
  },
});

module.exports = { aiRateLimiter, aiRateLimitKey };
