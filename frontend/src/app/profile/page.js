"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  Shield,
  User as UserIcon,
} from "lucide-react";
import { authApi, dashboardApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import {
  formatDate,
  getDashboardPathForRole,
  getInitials,
} from "@/lib/constants";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AppShell } from "@/components/AppShell";
import { ActiveStatusBadge, RoleBadge } from "@/components/Badges";
import { ErrorAlert } from "@/components/States";

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const toast = useToast();

  const [fullName, setFullName] = useState("");
  const [nameError, setNameError] = useState("");
  const [nameApiError, setNameApiError] = useState("");
  const [savingName, setSavingName] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwErrors, setPwErrors] = useState({});
  const [pwApiError, setPwApiError] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  const [summary, setSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(true);

  useEffect(() => {
    if (user?.full_name) {
      setFullName(user.full_name);
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    dashboardApi
      .summary()
      .then((res) => {
        if (active) setSummary(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingSummary(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setNameError("");
    setNameApiError("");

    if (!fullName.trim() || fullName.trim().length < 2) {
      setNameError("Full name must be at least 2 characters.");
      return;
    }

    setSavingName(true);
    try {
      const updated = await authApi.updateMe({ full_name: fullName.trim() });
      setUser(updated);
      toast.success("Profile name updated.");
    } catch (err) {
      setNameApiError(err.message || "Failed to update profile.");
    } finally {
      setSavingName(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwApiError("");
    const errs = {};

    if (!currentPassword) {
      errs.currentPassword = "Current password is required.";
    }
    if (!newPassword || newPassword.length < 8) {
      errs.newPassword = "New password must be at least 8 characters.";
    }
    if (newPassword !== confirmPassword) {
      errs.confirmPassword = "Passwords do not match.";
    }

    setPwErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingPw(true);
    try {
      await authApi.updateMe({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password changed successfully.");
    } catch (err) {
      setPwApiError(err.message || "Failed to update password.");
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <ProtectedRoute>
      <AppShell
        title="Profile & Security"
        subtitle="Manage your personal account details, password, and task summary."
        breadcrumbs={[
          { label: "Dashboard", href: getDashboardPathForRole(user?.role) },
          { label: "Profile" },
        ]}
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Account Summary Card */}
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-subtle">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-lg font-semibold text-white">
                  {getInitials(user?.full_name)}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold text-slate-900">
                    {user?.full_name}
                  </h2>
                  <p className="truncate text-xs text-slate-500">
                    {user?.email}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <RoleBadge role={user?.role} />
                    <ActiveStatusBadge isActive={user?.is_active ?? true} />
                  </div>
                </div>
              </div>

              <div className="mt-6 space-y-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-slate-500">
                    <Mail className="h-3.5 w-3.5" />
                    Email
                  </span>
                  <span className="font-medium text-slate-900">
                    {user?.email}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-slate-500">
                    <Shield className="h-3.5 w-3.5" />
                    Member Since
                  </span>
                  <span className="font-medium text-slate-900">
                    {formatDate(user?.created_at)}
                  </span>
                </div>
              </div>
            </div>

            {/* Personal Task Snapshot */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-subtle">
              <div className="mb-4 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-indigo-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Workspace Snapshot
                </h3>
              </div>

              {loadingSummary ? (
                <div className="space-y-2.5 animate-pulse">
                  <div className="h-10 rounded-lg bg-slate-100" />
                  <div className="h-10 rounded-lg bg-slate-100" />
                  <div className="h-10 rounded-lg bg-slate-100" />
                </div>
              ) : summary ? (
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <p className="text-[11px] font-medium text-slate-500">
                      Projects
                    </p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">
                      {summary.total_projects ?? 0}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <p className="text-[11px] font-medium text-slate-500">
                      Tasks
                    </p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">
                      {summary.total_tasks ?? 0}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <p className="text-[11px] font-medium text-slate-500">
                      Completed
                    </p>
                    <p className="mt-1 text-lg font-semibold text-emerald-700 tabular-nums">
                      {summary.status_counts?.completed ?? 0}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <p className="text-[11px] font-medium text-slate-500">
                      Completion
                    </p>
                    <p className="mt-1 text-lg font-semibold text-indigo-600 tabular-nums">
                      {Math.round(Number(summary.completion_percentage ?? 0))}%
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Summary metrics unavailable.
                </p>
              )}
            </div>
          </div>

          {/* Right Forms */}
          <div className="space-y-6 lg:col-span-2">
            {/* Update Profile Form */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-subtle">
              <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                <UserIcon className="h-4 w-4 text-slate-500" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Personal Information
                  </h3>
                  <p className="text-xs text-slate-500">
                    Update your display name across projects, tasks, and comments.
                  </p>
                </div>
              </div>

              <form onSubmit={handleUpdateProfile} className="space-y-4">
                {nameApiError && (
                  <ErrorAlert title="Update failed" message={nameApiError} />
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
                    />
                    {nameError && (
                      <p className="mt-1 text-xs text-rose-600">{nameError}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Email Address
                    </label>
                    <input
                      type="email"
                      readOnly
                      value={user?.email || ""}
                      className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingName}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-subtle hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {savingName && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Save Profile
                  </button>
                </div>
              </form>
            </div>

            {/* Change Password Form */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-subtle">
              <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                <KeyRound className="h-4 w-4 text-slate-500" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Change Password
                  </h3>
                  <p className="text-xs text-slate-500">
                    Verify your current password to set a new strong password.
                  </p>
                </div>
              </div>

              <form onSubmit={handleChangePassword} className="space-y-4">
                {pwApiError && (
                  <ErrorAlert
                    title="Password update failed"
                    message={pwApiError}
                  />
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Current Password
                  </label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
                  />
                  {pwErrors.currentPassword && (
                    <p className="mt-1 text-xs text-rose-600">
                      {pwErrors.currentPassword}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      New Password
                    </label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
                    />
                    {pwErrors.newPassword && (
                      <p className="mt-1 text-xs text-rose-600">
                        {pwErrors.newPassword}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
                    />
                    {pwErrors.confirmPassword && (
                      <p className="mt-1 text-xs text-rose-600">
                        {pwErrors.confirmPassword}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingPw}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-subtle hover:bg-slate-800 disabled:opacity-50"
                  >
                    {savingPw && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Update Password
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
