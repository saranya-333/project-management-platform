"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { getDashboardPathForRole } from "@/lib/constants";
import { FullPageLoader } from "@/components/States";

export default function DashboardDispatcherPage() {
  const router = useRouter();
  const { user, loading, isAuthenticated } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!isAuthenticated || !user) {
      router.replace("/login");
      return;
    }
    router.replace(getDashboardPathForRole(user.role));
  }, [loading, isAuthenticated, user, router]);

  return <FullPageLoader message="Routing to your dashboard..." />;
}
