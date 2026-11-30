import apiFetch from "./api.js";

/**
 * Fetch current user profile from the backend.
 */
export async function fetchCurrentUser() {
  console.log("[Auth] Fetching /api/auth/me");
  try {
    const data = await apiFetch("/auth/me");
    console.log("[Auth] /api/auth/me success:", data.email);
    return data;
  } catch (err) {
    console.error("[Auth] /api/auth/me failed:", err.message);
    throw err;
  }
}

/**
 * Clear session cookie and redirect to login.
 */
export async function logout() {
  try {
    await apiFetch("/auth/logout", { method: "POST" });
  } catch {
    // Redirect to login even if cookie clear request fails
  }
  window.location.href = "/login";
}

/**
 * Get the Google OAuth login URL (server will redirect).
 */
export function getGoogleLoginURL() {
  const base = import.meta.env.VITE_API_BASE_URL || "/api";
  return `${base}/auth/google`;
}
