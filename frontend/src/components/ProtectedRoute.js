"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { getDashboardPathForRole } from "@/lib/constants";
import { FullPageLoader } from "@/components/States";

export function ProtectedRoute({ children, allowedRoles }) {
  const router = useRouter();
  const { user, loading, isAuthenticated } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!isAuthenticated) {
      router.replace("/login");
      return;
    }
    if (
      Array.isArray(allowedRoles) &&
      allowedRoles.length > 0 &&
      !allowedRoles.includes(user?.role)
    ) {
      router.replace(getDashboardPathForRole(user?.role));
    }
  }, [loading, isAuthenticated, allowedRoles, user, router]);

  if (loading) {
    return <FullPageLoader message="Verifying session..." />;
  }

  if (!isAuthenticated) {
    return <FullPageLoader message="Redirecting to sign in..." />;
  }

  if (
    Array.isArray(allowedRoles) &&
    allowedRoles.length > 0 &&
    !allowedRoles.includes(user?.role)
  ) {
    return <FullPageLoader message="Redirecting to your dashboard..." />;
  }

  return children;
}

export function RoleGuard({ allowedRoles, fallback = null, children }) {
  const { user } = useAuth();
  if (!user || !allowedRoles.includes(user.role)) {
    return fallback;
  }
  return children;
}
