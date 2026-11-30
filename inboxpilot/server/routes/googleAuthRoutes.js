const express = require("express");
const { google } = require("googleapis");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { generateState, verifyState } = require("../utils/oauthState");
const { loginCodes } = require("../utils/loginCodes");
const { authCookieOptions } = require("../utils/authCookie");

const router = express.Router();

function createOAuthClient() {
  const callbackUrl =
    process.env.GOOGLE_CALLBACK_URL || process.env.GOOGLE_REDIRECT_URI;

  if (
    !process.env.GOOGLE_CLIENT_ID ||
    !process.env.GOOGLE_CLIENT_SECRET ||
    !callbackUrl
  ) {
    throw new Error("Google OAuth environment variables are missing.");
  }

  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    callbackUrl
  );
}

// Redirect user to Google consent screen
router.get("/google", (req, res) => {
  try {
    const oauth2Client = createOAuthClient();
    const scopes = [
      process.env.GMAIL_SCOPES ||
        "https://www.googleapis.com/auth/gmail.readonly",
    ];
    const state = generateState();

    res.cookie("oauth_state", state, {
      httpOnly: true,
      sameSite: "lax",
      secure: req.secure,
      path: "/api/auth",
      maxAge: 10 * 60 * 1000,
    });

    const url = oauth2Client.generateAuthUrl({
      access_type: "offline",
      prompt: "consent",
      scope: scopes,
      state,
    });

    res.redirect(url);
  } catch (error) {
    console.error("Google OAuth start error:", error.message);
    res.status(500).send("Google OAuth is not configured correctly.");
  }
});

// Google OAuth callback - exchange code, save user & tokens, issue JWT
router.get("/google/callback", async (req, res) => {
  console.log("[OAuth Callback] Reached. Code present:", Boolean(req.query.code));
  const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";

  if (!verifyState(req.query.state, req.cookies?.oauth_state)) {
    res.clearCookie("oauth_state", { path: "/api/auth" });
    return res.redirect(`${clientUrl}/login?error=oauth_state_mismatch`);
  }
  res.clearCookie("oauth_state", { path: "/api/auth" });

  try {
    const { code } = req.query;

    if (!code) {
      console.error("[OAuth Callback] No authorization code in query params");
      return res.status(400).send("Missing Google authorization code");
    }

    const oauth2Client = createOAuthClient();
    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);
    console.log("[OAuth Callback] Google tokens obtained, has refresh:", Boolean(tokens.refresh_token));

    // Fetch Gmail profile
    const gmail = google.gmail({ version: "v1", auth: oauth2Client });
    const profile = await gmail.users.getProfile({ userId: "me" });
    console.log("[OAuth Callback] Gmail profile fetched:", profile.data.emailAddress);

    // Fetch Google user info for name/picture
    const oauth2 = google.oauth2({ version: "v2", auth: oauth2Client });
    let userInfo = {};
    try {
      const infoRes = await oauth2.userinfo.get();
      userInfo = infoRes.data;
    } catch (err) {
      console.warn("[OAuth Callback] Could not fetch user info:", err.message);
    }

    // Save or update user in MongoDB
    const user = await User.findOrCreateFromGoogle(
      {
        emailAddress: profile.data.emailAddress,
        name: userInfo.name || null,
        picture: userInfo.picture || null,
      },
      tokens
    );
    console.log("[OAuth Callback] User saved/updated:", user.email, "ID:", user._id);

    // Issue single-use login code and redirect to frontend exchange route
    const loginCode = loginCodes.issue(user._id);
    const redirectUrl = `${clientUrl}/auth/exchange?code=${loginCode}&gmail=connected`;
    console.log("[OAuth Callback] Redirecting to:", clientUrl + "/auth/exchange?code=<code>&gmail=connected");
    res.redirect(redirectUrl);
  } catch (error) {
    console.error("[OAuth Callback] Error:", error.message);
    res.redirect(`${clientUrl}/login?error=oauth_failed`);
  }
});

// Exchange single-use login code for an httpOnly auth_token cookie
router.post("/exchange", async (req, res) => {
  try {
    const { code } = req.body || {};
    const userId = loginCodes.consume(code);
    if (!userId) {
      return res.status(401).json({ error: "Invalid or expired login code." });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(401).json({ error: "Invalid or expired login code." });
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is not configured");
    }

    const jwtPayload = {
      userId: user._id,
      email: user.email,
    };

    const token = jwt.sign(jwtPayload, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    });

    res.cookie("auth_token", token, {
      ...authCookieOptions(req),
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({ ok: true });
  } catch (error) {
    console.error("[Auth Exchange] Error:", error.message);
    res.status(500).json({ error: "Authentication exchange failed." });
  }
});

// Clear the httpOnly auth_token cookie
router.post("/logout", (req, res) => {
  res.clearCookie("auth_token", authCookieOptions(req));
  res.json({ ok: true });
});

module.exports = router;
