// ============================================================================
// FLOATING LIVE CHAT — Auto-switches Admin Desk vs Customer/Visitor Chat
// ============================================================================

import React from "react";
import { useAuthStore } from "@store/auth.store";
import { TokenManager } from "@core/api/client";
import { AdminFloatingLiveChat } from "./AdminFloatingLiveChat";
import { CustomerPublicFloatingChat } from "./CustomerPublicFloatingChat";

const ADMIN_ROLES = new Set([
  "super_admin",
  "admin",
  "compliance_officer",
  "support_agent",
  "analyst",
]);

export const FloatingLiveChat: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const accessToken = TokenManager.getAccessToken();
  const isAdmin = Boolean(
    user && accessToken && user.role && ADMIN_ROLES.has(String(user.role).toLowerCase()),
  );

  if (isAdmin) {
    return <AdminFloatingLiveChat />;
  }
  return <CustomerPublicFloatingChat />;
};

export default FloatingLiveChat;
