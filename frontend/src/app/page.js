"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { getDashboardPathForRole } from "@/lib/constants";
import { FullPageLoader } from "@/components/States";

export default function HomePage() {
  const router = useRouter();
  const { user, loading, isAuthenticated } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (isAuthenticated && user) {
      router.replace(getDashboardPathForRole(user.role));
    } else {
      router.replace("/login");
    }
  }, [loading, isAuthenticated, user, router]);

  return <FullPageLoader message="Preparing your workspace..." />;
}
