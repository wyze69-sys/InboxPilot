import { useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import apiFetch from "../services/api.js";

export default function AuthExchange() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const exchangedRef = useRef(false);

  useEffect(() => {
    if (exchangedRef.current) {
      return;
    }
    exchangedRef.current = true;

    const code = searchParams.get("code");
    if (!code) {
      navigate("/login?error=oauth_failed", { replace: true });
      return;
    }

    apiFetch("/auth/exchange", {
      method: "POST",
      body: JSON.stringify({ code }),
    })
      .then(() => {
        navigate("/dashboard", { replace: true });
      })
      .catch(() => {
        navigate("/login?error=oauth_failed", { replace: true });
      });
  }, [navigate, searchParams]);

  return <div className="dashboard-loading">Signing you in...</div>;
}
