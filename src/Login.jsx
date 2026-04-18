// src/Login.jsx
import React from "react";
import GoogleLoginBtn from "./auth/GoogleLoginBtn";

export default function Login() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-900 text-white">
      <div className="p-6 bg-gray-800 rounded-md">
        <h2 className="text-2xl mb-4">Sign in</h2>
        <GoogleLoginBtn onSuccess={() => (window.location.href = "/")} />
        <p className="text-sm text-gray-400 mt-3">Sign in to access the AI tool.</p>
      </div>
    </div>
  );
}
