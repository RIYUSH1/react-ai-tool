// src/auth/GoogleLoginBtn.jsx
import React from "react";
import { useAuth } from "./AuthContext";

/**
 * Button that triggers Google Identity Services sign-in.
 * We decode id_token locally to get basic user info.
 * For production, send credential to server to verify.
 */
export default function GoogleLoginBtn({ onSuccess }) {
  const { saveUser } = useAuth();

  const doGoogleLogin = async () => {
    if (!window.google) {
      alert("Google SDK not loaded. Ensure public/index.html includes the GIS script.");
      return;
    }

    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) {
      alert("VITE_GOOGLE_CLIENT_ID is not set in .env");
      return;
    }

    google.accounts.id.initialize({
      client_id: clientId,
      callback: (response) => {
        try {
          // response.credential is id_token (JWT). Decode payload
          const payload = JSON.parse(atob(response.credential.split(".")[1]));
          const user = {
            name: payload.name,
            email: payload.email,
            picture: payload.picture,
            credential: response.credential, // keep if you want to verify server-side
          };
          saveUser(user);
          if (typeof onSuccess === "function") onSuccess(user);
        } catch (err) {
          console.error("Failed to decode credential:", err);
          alert("Login failed");
        }
      },
      ux_mode: "popup",
    });

    // Show Google One Tap / chooser
    google.accounts.id.prompt(); // will show chooser/prompt
  };

  return (
    <button
      onClick={doGoogleLogin}
      className="flex items-center space-x-2 px-4 py-2 rounded bg-white text-black"
    >
      <img src="https://www.svgrepo.com/show/355037/google.svg" alt="G" className="w-5 h-5" />
      <span>Sign in with Google</span>
    </button>
  );
}
