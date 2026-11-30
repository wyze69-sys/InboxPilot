import { Link } from "react-router-dom";
import { getGoogleLoginURL } from "../services/auth.js";

export default function Login() {
  return (
    <div className="login-page">
      <div className="login-card">
        <h1>InboxPilot</h1>
        <p>AI-powered email assistant for your Gmail inbox.</p>
        <a href={getGoogleLoginURL()} className="btn-google">
          Sign in with Google
        </a>
        <p className="login-note">
          Read-only access — InboxPilot will never send emails on your behalf.
        </p>
        <p className="login-note">
          <Link to="/privacy">Privacy Policy</Link> · <Link to="/terms">Terms of Service</Link>
        </p>
      </div>
    </div>
  );
}
