/**
 * Build httpOnly cookie options for auth_token based on whether the request is HTTPS.
 */
function authCookieOptions(req) {
  const isSecure = Boolean(req && req.secure);
  return {
    httpOnly: true,
    path: "/",
    sameSite: isSecure ? "none" : "lax",
    secure: isSecure,
  };
}

authCookieOptions.authCookieOptions = authCookieOptions;

module.exports = authCookieOptions;
