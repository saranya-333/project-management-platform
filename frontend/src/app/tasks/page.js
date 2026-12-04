"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownUp,
  Calendar,
  CheckSquare,
  Edit2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { projectsApi, tasksApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import {
  ROLES,
  TASK_PRIORITIES,
  TASK_STATUSES,
  formatDate,
  getDashboardPathForRole,
  isTaskOverdueClient,
} from "@/lib/constants";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AppShell } from "@/components/AppShell";
import {
  OverdueBadge,
  PriorityBadge,
  TaskStatusBadge,
} from "@/components/Badges";
import { Pagination } from "@/components/Pagination";
import { ConfirmDialog } from "@/components/Modal";
import { TaskFormModal } from "@/components/TaskFormModal";
import {
  EmptyState,
  ErrorAlert,
  FullPageLoader,
  TableSkeleton,
} from "@/components/States";

function TasksPageContent() {
  const { user } = useAuth();
  const toast = useToast();
  const searchParams = useSearchParams();

  const canManageTasks =
    user?.role === ROLES.ADMIN || user?.role === ROLES.PROJECT_MANAGER;

  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const limit = 10;

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(
    () => searchParams.get("status") || ""
  );
  const [priorityFilter, setPriorityFilter] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState("asc");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [deletingTask, setDeletingTask] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    projectsApi
      .list({ limit: 100 })
      .then((res) => {
        if (active) setProjects(res?.items || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await tasksApi.list({
        page,
        limit,
        search,
        status: statusFilter,
        priority: priorityFilter,
        project_id: projectFilter,
        overdue: overdueOnly ? true : "",
        sort_by: "due_date",
        sort_order: sortOrder,
      });
      setTasks(res?.items || []);
      setTotal(res?.total ?? 0);
      setTotalPages(res?.total_pages ?? 1);
    } catch (err) {
      setError(err.message || "Failed to load tasks.");
    } finally {
      setLoading(false);
    }
  }, [
    page,
    limit,
    search,
    statusFilter,
    priorityFilter,
    projectFilter,
    overdueOnly,
    sortOrder,
  ]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const handleDeleteTask = async () => {
    if (!deletingTask) return;
    setDeleting(true);
    try {
      await tasksApi.remove(deletingTask.id);
      toast.success(`Task "${deletingTask.title}" deleted.`);
      setDeletingTask(null);
      await loadTasks();
    } catch (err) {
      toast.error(err.message || "Failed to delete task.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ProtectedRoute>
      <AppShell
        title="Tasks"
        subtitle="Search, filter, prioritize, and monitor task deadlines across your workspace."
        breadcrumbs={[
          { label: "Dashboard", href: getDashboardPathForRole(user?.role) },
          { label: "Tasks" },
        ]}
        actions={
          canManageTasks && (
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-subtle transition hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              New Task
            </button>
          )
        }
      >
        {/* Filter & Sort Controls */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-subtle">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search tasks by title..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setPage(1);
                  setStatusFilter(e.target.value);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-600"
              >
                <option value="">All Statuses</option>
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                value={priorityFilter}
                onChange={(e) => {
                  setPage(1);
                  setPriorityFilter(e.target.value);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-600"
              >
                <option value="">All Priorities</option>
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <select
                value={projectFilter}
                onChange={(e) => {
                  setPage(1);
                  setProjectFilter(e.target.value);
                }}
                className="max-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-600"
              >
                <option value="">All Projects</option>
                {projects.map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  setOverdueOnly((prev) => !prev);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                  overdueOnly
                    ? "border-rose-300 bg-rose-50 text-rose-700"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Overdue Only
              </button>

              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowDownUp className="h-3.5 w-3.5" />
                Due Date ({sortOrder === "asc" ? "Earliest" : "Latest"})
              </button>
            </div>
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : error ? (
          <ErrorAlert
            title="Unable to load tasks"
            message={error}
            onRetry={loadTasks}
          />
        ) : tasks.length === 0 ? (
          <EmptyState
            icon={CheckSquare}
            title="No tasks found"
            description="No tasks match your current filters."
            action={
              canManageTasks && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingTask(null);
                    setFormOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create Task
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
                    <th className="px-6 py-3.5">Task</th>
                    <th className="px-6 py-3.5">Project</th>
                    <th className="px-6 py-3.5">Assignee</th>
                    <th className="px-6 py-3.5">Priority</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5">Due Date</th>
                    <th className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tasks.map((task) => {
                    const overdue = isTaskOverdueClient(task);
                    return (
                      <tr key={task.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/tasks/${task.id}`}
                              className="font-semibold text-slate-900 hover:text-indigo-600"
                            >
                              {task.title}
                            </Link>
                            {overdue && <OverdueBadge />}
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            ID: {String(task.id).slice(0, 8)}
                          </p>
                        </td>
                        <td className="px-6 py-4 text-xs text-slate-700">
                          {task.project_id || task.project?.id ? (
                            <Link
                              href={`/projects/${task.project_id || task.project?.id}`}
                              className="font-medium text-slate-700 hover:text-indigo-600"
                            >
                              {task.project?.name ||
                                task.project_name ||
                                "Project"}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-6 py-4 text-xs text-slate-700">
                          {task.assignee?.full_name ||
                            task.assigned_to_name ||
                            "Unassigned"}
                        </td>
                        <td className="px-6 py-4">
                          <PriorityBadge priority={task.priority} />
                        </td>
                        <td className="px-6 py-4">
                          <TaskStatusBadge status={task.status} />
                        </td>
                        <td className="px-6 py-4 text-xs">
                          <span
                            className={`inline-flex items-center gap-1.5 ${
                              overdue
                                ? "font-semibold text-rose-600"
                                : "text-slate-600"
                            }`}
                          >
                            <Calendar className="h-3.5 w-3.5" />
                            {formatDate(task.due_date)}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              href={`/tasks/${task.id}`}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              View
                            </Link>
                            {canManageTasks && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTask(task);
                                    setFormOpen(true);
                                  }}
                                  title="Edit task"
                                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingTask(task)}
                                  title="Delete task"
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

        <TaskFormModal
          open={formOpen}
          onClose={() => {
            setFormOpen(false);
            setEditingTask(null);
          }}
          task={editingTask}
          onSuccess={loadTasks}
        />

        <ConfirmDialog
          open={Boolean(deletingTask)}
          onClose={() => setDeletingTask(null)}
          onConfirm={handleDeleteTask}
          loading={deleting}
          title="Delete Task"
          message={`Are you sure you want to delete "${deletingTask?.title}"? All comments and activity history for this task will be permanently deleted.`}
          confirmLabel="Delete Task"
        />
      </AppShell>
    </ProtectedRoute>
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<FullPageLoader message="Loading tasks..." />}>
      <TasksPageContent />
    </Suspense>
  );
}
