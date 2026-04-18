// src/auth/RequireAuth.jsx
import React from "react";
import { Navigate } from "react-router-dom";

export default function RequireAuth({ children }) {
  const user = JSON.parse(localStorage.getItem("auth_user") || "null");
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
}
