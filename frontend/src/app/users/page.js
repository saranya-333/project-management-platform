"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Edit2,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users as UsersIcon,
} from "lucide-react";
import { usersApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { ROLES, ROLE_OPTIONS, formatDate, getInitials } from "@/lib/constants";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AppShell } from "@/components/AppShell";
import { ActiveStatusBadge, RoleBadge } from "@/components/Badges";
import { Pagination } from "@/components/Pagination";
import { ConfirmDialog, Modal } from "@/components/Modal";
import { EmptyState, ErrorAlert, TableSkeleton } from "@/components/States";

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const limit = 10;

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState(ROLES.DEVELOPER);
  const [createErrors, setCreateErrors] = useState({});
  const [createApiError, setCreateApiError] = useState("");
  const [creating, setCreating] = useState(false);

  // Edit modal
  const [editingUser, setEditingUser] = useState(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState(ROLES.DEVELOPER);
  const [editActive, setEditActive] = useState(true);
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Confirm status toggle / deactivate
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [togglingStatus, setTogglingStatus] = useState(false);

  // Confirm permanent delete
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingUser, setDeletingUser] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await usersApi.list({
        page,
        limit,
        search,
        role: roleFilter,
        is_active: activeFilter,
      });
      setUsers(res?.items || []);
      setTotal(res?.total ?? 0);
      setTotalPages(res?.total_pages ?? 1);
    } catch (err) {
      setError(err.message || "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, roleFilter, activeFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openCreateModal = () => {
    setNewName("");
    setNewEmail("");
    setNewPassword("");
    setNewRole(ROLES.DEVELOPER);
    setCreateErrors({});
    setCreateApiError("");
    setCreateOpen(true);
  };

  const validateCreate = () => {
    const errs = {};
    if (!newName.trim() || newName.trim().length < 2) {
      errs.full_name = "Full name must be at least 2 characters.";
    }
    if (!newEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) {
      errs.email = "Enter a valid email address.";
    }
    if (!newPassword || newPassword.length < 8) {
      errs.password = "Password must be at least 8 characters.";
    }
    setCreateErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreateApiError("");
    if (!validateCreate()) return;

    setCreating(true);
    try {
      await usersApi.create({
        full_name: newName.trim(),
        email: newEmail.trim().toLowerCase(),
        password: newPassword,
        role: newRole,
      });
      toast.success("User account created successfully.");
      setCreateOpen(false);
      await loadUsers();
    } catch (err) {
      setCreateApiError(err.message || "Failed to create user.");
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (u) => {
    setEditingUser(u);
    setEditName(u.full_name || "");
    setEditRole(u.role || ROLES.DEVELOPER);
    setEditActive(Boolean(u.is_active));
    setEditError("");
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!editName.trim() || editName.trim().length < 2) {
      setEditError("Full name must be at least 2 characters.");
      return;
    }

    setEditError("");
    setSavingEdit(true);
    try {
      await usersApi.update(editingUser.id, {
        full_name: editName.trim(),
        role: editRole,
        is_active: editActive,
      });
      toast.success("User updated successfully.");
      setEditingUser(null);
      await loadUsers();
    } catch (err) {
      setEditError(err.message || "Failed to update user.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!confirmTarget) return;
    setTogglingStatus(true);
    try {
      const nextActive = !confirmTarget.is_active;
      await usersApi.update(confirmTarget.id, { is_active: nextActive });
      toast.success(
        nextActive
          ? `${confirmTarget.full_name} reactivated.`
          : `${confirmTarget.full_name} deactivated.`
      );
      setConfirmTarget(null);
      await loadUsers();
    } catch (err) {
      toast.error(err.message || "Failed to update user status.");
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingUser(true);
    try {
      await usersApi.remove(deleteTarget.id, true);
      toast.success(`${deleteTarget.full_name} permanently deleted.`);
      setDeleteTarget(null);
      if (users.length === 1 && page > 1) {
        setPage((prev) => Math.max(1, prev - 1));
      } else {
        await loadUsers();
      }
    } catch (err) {
      toast.error(err.message || "Failed to delete user.");
    } finally {
      setDeletingUser(false);
    }
  };

  return (
    <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
      <AppShell
        title="User Management"
        subtitle="Provision team accounts, assign workspace roles, and manage access."
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard/admin" },
          { label: "Users" },
        ]}
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-subtle transition hover:bg-indigo-700"
          >
            <UserPlus className="h-4 w-4" />
            Create User
          </button>
        }
      >
        {/* Filter Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-subtle sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by name or email..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={roleFilter}
              onChange={(e) => {
                setPage(1);
                setRoleFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-600"
            >
              <option value="">All Roles</option>
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>

            <select
              value={activeFilter}
              onChange={(e) => {
                setPage(1);
                setActiveFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-600"
            >
              <option value="">All Statuses</option>
              <option value="true">Active Only</option>
              <option value="false">Inactive Only</option>
            </select>
          </div>
        </div>

        {/* Table / States */}
        {loading ? (
          <TableSkeleton rows={6} columns={5} />
        ) : error ? (
          <ErrorAlert
            title="Unable to load users"
            message={error}
            onRetry={loadUsers}
          />
        ) : users.length === 0 ? (
          <EmptyState
            icon={UsersIcon}
            title="No users match your filters"
            description="Adjust your search query or create a new team member account."
            action={
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Create User
              </button>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-subtle">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-3.5">User</th>
                    <th className="px-6 py-3.5">Role</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5">Created</th>
                    <th className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const isSelf = u.id === currentUser?.id;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">
                              {getInitials(u.full_name)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="truncate font-semibold text-slate-900">
                                  {u.full_name}
                                </p>
                                {isSelf && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                    You
                                  </span>
                                )}
                              </div>
                              <p className="truncate text-xs text-slate-500">
                                {u.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <RoleBadge role={u.role} />
                        </td>
                        <td className="px-6 py-4">
                          <ActiveStatusBadge isActive={u.is_active} />
                        </td>
                        <td className="px-6 py-4 text-xs text-slate-500">
                          {formatDate(u.created_at)}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            {!isSelf && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setConfirmTarget(u)}
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                                    u.is_active
                                      ? "border-amber-200 bg-amber-50/50 text-amber-700 hover:bg-amber-50"
                                      : "border-emerald-200 bg-emerald-50/50 text-emerald-700 hover:bg-emerald-50"
                                  }`}
                                >
                                  {u.is_active ? (
                                    <>
                                      <UserX className="h-3.5 w-3.5" />
                                      Deactivate
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="h-3.5 w-3.5" />
                                      Activate
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(u)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/50 px-2.5 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
                                  title="Permanently delete user"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <Pagination
              page={page}
              totalPages={totalPages}
              total={total}
              limit={limit}
              onPageChange={setPage}
            />
          </div>
        )}

        {/* Create User Modal */}
        <Modal
          open={createOpen}
          onClose={creating ? undefined : () => setCreateOpen(false)}
          title="Create Team Account"
          description="Provision a new Admin, Project Manager, or Developer account."
          footer={
            <>
              <button
                type="button"
                disabled={creating}
                onClick={() => setCreateOpen(false)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="create-user-form"
                disabled={creating}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Create Account
              </button>
            </>
          }
        >
          <form
            id="create-user-form"
            onSubmit={handleCreateUser}
            className="space-y-4"
            noValidate
          >
            {createApiError && (
              <ErrorAlert title="Error" message={createApiError} />
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Jordan Lee"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
              />
              {createErrors.full_name && (
                <p className="mt-1 text-xs text-rose-600">
                  {createErrors.full_name}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Email Address <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="jordan.lee@company.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
              />
              {createErrors.email && (
                <p className="mt-1 text-xs text-rose-600">
                  {createErrors.email}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Temporary Password <span className="text-rose-500">*</span>
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
              />
              {createErrors.password && (
                <p className="mt-1 text-xs text-rose-600">
                  {createErrors.password}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Role <span className="text-rose-500">*</span>
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </form>
        </Modal>

        {/* Edit User Modal */}
        <Modal
          open={Boolean(editingUser)}
          onClose={savingEdit ? undefined : () => setEditingUser(null)}
          title="Edit User Role & Details"
          description={editingUser?.email || ""}
          footer={
            <>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingUser(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="edit-user-form"
                disabled={savingEdit}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {savingEdit && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Save Changes
              </button>
            </>
          }
        >
          <form
            id="edit-user-form"
            onSubmit={handleSaveEdit}
            className="space-y-4"
          >
            {editError && <ErrorAlert title="Error" message={editError} />}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Full Name
              </label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Workspace Role
              </label>
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value)}
                disabled={editingUser?.id === currentUser?.id}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 disabled:bg-slate-100"
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
              {editingUser?.id === currentUser?.id && (
                <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Your own role cannot be downgraded from this view.
                </p>
              )}
            </div>

            {editingUser?.id !== currentUser?.id && (
              <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                />
                Account is active and permitted to sign in
              </label>
            )}
          </form>
        </Modal>

        {/* Confirm Deactivate/Activate */}
        <ConfirmDialog
          open={Boolean(confirmTarget)}
          onClose={() => setConfirmTarget(null)}
          onConfirm={handleConfirmToggle}
          loading={togglingStatus}
          tone={confirmTarget?.is_active ? "danger" : "primary"}
          confirmLabel={
            confirmTarget?.is_active ? "Deactivate User" : "Activate User"
          }
          title={
            confirmTarget?.is_active
              ? "Deactivate User Account"
              : "Activate User Account"
          }
          message={
            confirmTarget?.is_active
              ? `Deactivating ${confirmTarget?.full_name} will immediately block them from signing in while preserving their task history and comments.`
              : `Reactivate ${confirmTarget?.full_name} so they can sign in and access assigned tasks again?`
          }
        />

        {/* Confirm Permanent Delete */}
        <ConfirmDialog
          open={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          onConfirm={handleConfirmDelete}
          loading={deletingUser}
          tone="danger"
          confirmLabel="Delete User"
          title="Delete User Permanently"
          message={`Are you sure you want to permanently delete ${deleteTarget?.full_name} (${deleteTarget?.email})? This cannot be undone. Users linked to existing projects, tasks, comments, or activity logs cannot be permanently deleted and should be deactivated instead.`}
        />
      </AppShell>
    </ProtectedRoute>
  );
}
