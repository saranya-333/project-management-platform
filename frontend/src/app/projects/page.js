"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Edit2,
  FolderKanban,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { projectsApi, usersApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import {
  PROJECT_STATUSES,
  ROLES,
  formatDate,
  getDashboardPathForRole,
} from "@/lib/constants";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AppShell } from "@/components/AppShell";
import { ProjectStatusBadge } from "@/components/Badges";
import { Pagination } from "@/components/Pagination";
import { ConfirmDialog } from "@/components/Modal";
import {
  ManageMembersModal,
  ProjectFormModal,
} from "@/components/ProjectFormModal";
import { EmptyState, ErrorAlert, TableSkeleton } from "@/components/States";

export default function ProjectsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === ROLES.ADMIN;
  const isPM = user?.role === ROLES.PROJECT_MANAGER;

  const [projects, setProjects] = useState([]);
  const [managers, setManagers] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const limit = 10;

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [managerFilter, setManagerFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [membersProject, setMembersProject] = useState(null);
  const [deletingProject, setDeletingProject] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    usersApi
      .list({ role: ROLES.PROJECT_MANAGER, limit: 100 })
      .then((res) => {
        if (active) setManagers(res?.items || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await projectsApi.list({
        page,
        limit,
        search,
        status: statusFilter,
        manager_id: managerFilter,
      });
      setProjects(res?.items || []);
      setTotal(res?.total ?? 0);
      setTotalPages(res?.total_pages ?? 1);
    } catch (err) {
      setError(err.message || "Failed to load projects.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusFilter, managerFilter]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleOpenMembers = async (project) => {
    try {
      const fullProject = await projectsApi.get(project.id);
      setMembersProject(fullProject);
    } catch (err) {
      toast.error(err.message || "Unable to load project team.");
    }
  };

  const handleOpenEdit = async (project) => {
    try {
      const fullProject = await projectsApi.get(project.id);
      setEditingProject(fullProject);
      setFormOpen(true);
    } catch {
      setEditingProject(project);
      setFormOpen(true);
    }
  };

  const handleDeleteProject = async () => {
    if (!deletingProject) return;
    setDeleting(true);
    try {
      await projectsApi.remove(deletingProject.id);
      toast.success(`Project "${deletingProject.name}" deleted.`);
      setDeletingProject(null);
      await loadProjects();
    } catch (err) {
      toast.error(err.message || "Failed to delete project.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ProtectedRoute>
      <AppShell
        title="Projects"
        subtitle="Manage delivery initiatives, timelines, managers, and assigned engineering teams."
        breadcrumbs={[
          { label: "Dashboard", href: getDashboardPathForRole(user?.role) },
          { label: "Projects" },
        ]}
        actions={
          isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingProject(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-subtle transition hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              New Project
            </button>
          )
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
              placeholder="Search projects by name..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-600"
            >
              <option value="">All Statuses</option>
              {PROJECT_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>

            {isAdmin && (
              <select
                value={managerFilter}
                onChange={(e) => {
                  setPage(1);
                  setManagerFilter(e.target.value);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-600"
              >
                <option value="">All Managers</option>
                {managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <TableSkeleton rows={6} columns={5} />
        ) : error ? (
          <ErrorAlert
            title="Unable to load projects"
            message={error}
            onRetry={loadProjects}
          />
        ) : projects.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="No projects found"
            description={
              isAdmin
                ? "No projects match your current filters. Create a project to start tracking tasks."
                : "No projects are currently assigned to you."
            }
            action={
              isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingProject(null);
                    setFormOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create Project
                </button>
              )
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-subtle">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-3.5">Project</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5">Project Manager</th>
                    <th className="px-6 py-3.5">Timeline</th>
                    <th className="px-6 py-3.5 text-center">Team / Tasks</th>
                    <th className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {projects.map((p) => {
                    const canManageMembers =
                      isAdmin || (isPM && p.manager_id === user?.id);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-4">
                          <Link
                            href={`/projects/${p.id}`}
                            className="font-semibold text-slate-900 hover:text-indigo-600"
                          >
                            {p.name}
                          </Link>
                          {p.description && (
                            <p className="mt-0.5 line-clamp-1 max-w-xs text-xs text-slate-500">
                              {p.description}
                            </p>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <ProjectStatusBadge status={p.status} />
                        </td>
                        <td className="px-6 py-4 text-xs text-slate-700">
                          <span className="inline-flex items-center gap-1.5">
                            <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                            {p.manager?.full_name || p.manager_name || "Unassigned"}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            {formatDate(p.start_date)} – {formatDate(p.end_date)}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-center text-xs text-slate-600 tabular-nums">
                          {p.member_count ?? p.developers?.length ?? 0} devs ·{" "}
                          {p.task_count ?? 0} tasks
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              href={`/projects/${p.id}`}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              View
                            </Link>
                            {canManageMembers && (
                              <button
                                type="button"
                                onClick={() => handleOpenMembers(p)}
                                title="Manage developers"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Users className="h-3.5 w-3.5" />
                                Team
                              </button>
                            )}
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(p)}
                                  title="Edit project"
                                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingProject(p)}
                                  title="Delete project"
                                  className="rounded-lg border border-rose-200 bg-rose-50/40 p-1.5 text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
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

        <ProjectFormModal
          open={formOpen}
          onClose={() => {
            setFormOpen(false);
            setEditingProject(null);
          }}
          project={editingProject}
          onSuccess={loadProjects}
        />

        <ManageMembersModal
          open={Boolean(membersProject)}
          onClose={() => setMembersProject(null)}
          project={membersProject}
          onSuccess={loadProjects}
        />

        <ConfirmDialog
          open={Boolean(deletingProject)}
          onClose={() => setDeletingProject(null)}
          onConfirm={handleDeleteProject}
          loading={deleting}
          title="Delete Project"
          message={`Are you sure you want to delete "${deletingProject?.name}"? All tasks, comments, and activity logs within this project will be permanently removed.`}
          confirmLabel="Delete Project"
        />
      </AppShell>
    </ProtectedRoute>
  );
}
