"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Edit2,
  ListTodo,
  Plus,
  UserCheck,
  Users,
} from "lucide-react";
import { projectsApi, tasksApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import {
  ROLES,
  TASK_STATUSES,
  formatDate,
  getInitials,
  isTaskOverdueClient,
} from "@/lib/constants";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AppShell } from "@/components/AppShell";
import {
  OverdueBadge,
  PriorityBadge,
  ProjectStatusBadge,
  TaskStatusBadge,
} from "@/components/Badges";
import {
  ManageMembersModal,
  ProjectFormModal,
} from "@/components/ProjectFormModal";
import { TaskFormModal } from "@/components/TaskFormModal";
import {
  DashboardSkeleton,
  EmptyState,
  ErrorAlert,
} from "@/components/States";

export default function ProjectDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [newTaskOpen, setNewTaskOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError("");
    try {
      const [projRes, tasksRes] = await Promise.all([
        projectsApi.get(id),
        tasksApi.list({
          project_id: id,
          status: statusFilter,
          limit: 50,
          sort_by: "due_date",
          sort_order: "asc",
        }),
      ]);
      setProject(projRes);
      setTasks(tasksRes?.items || []);
    } catch (err) {
      setError(err.message || "Failed to load project details.");
    } finally {
      setLoading(false);
    }
  }, [id, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isAdmin = user?.role === ROLES.ADMIN;
  const isAssignedPM =
    user?.role === ROLES.PROJECT_MANAGER &&
    (project?.manager_id === user?.id || project?.manager?.id === user?.id);
  const canManageProjectTeam = isAdmin || isAssignedPM;

  const developers = project?.developers || [];

  return (
    <ProtectedRoute>
      <AppShell
        title={project?.name || "Project Details"}
        breadcrumbs={[
          { label: "Projects", href: "/projects" },
          { label: project?.name || "Details" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/projects"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Projects
            </Link>
            {isAdmin && project && (
              <button
                type="button"
                onClick={() => setEditProjectOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Edit2 className="h-3.5 w-3.5" />
                Edit Project
              </button>
            )}
            {canManageProjectTeam && project && (
              <button
                type="button"
                onClick={() => setNewTaskOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-subtle hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                New Task
              </button>
            )}
          </div>
        }
      >
        {loading ? (
          <DashboardSkeleton />
        ) : error ? (
          <ErrorAlert
            title="Unable to load project"
            message={error}
            onRetry={loadData}
          />
        ) : project ? (
          <div className="space-y-6">
            {/* Overview Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-subtle">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-lg font-semibold text-slate-900">
                      {project.name}
                    </h2>
                    <ProjectStatusBadge status={project.status} />
                  </div>
                  <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
                    {project.description || "No description provided."}
                  </p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <UserCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Project Manager
                    </p>
                    <p className="text-sm font-medium text-slate-900">
                      {project.manager?.full_name || "Unassigned"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <Calendar className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Schedule
                    </p>
                    <p className="text-sm font-medium text-slate-900">
                      {formatDate(project.start_date)} –{" "}
                      {formatDate(project.end_date)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                    <ListTodo className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Project Scope
                    </p>
                    <p className="text-sm font-medium text-slate-900 tabular-nums">
                      {developers.length} Developers · {tasks.length} Tasks
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Grid: Assigned Developers + Project Tasks */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Developers Panel */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-subtle">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-slate-500" />
                    <h3 className="text-sm font-semibold text-slate-900">
                      Assigned Developers
                    </h3>
                  </div>
                  {canManageProjectTeam && (
                    <button
                      type="button"
                      onClick={() => setMembersOpen(true)}
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      Manage
                    </button>
                  )}
                </div>

                {developers.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center text-xs text-slate-500">
                    No developers assigned to this project yet.
                    {canManageProjectTeam && (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => setMembersOpen(true)}
                          className="font-semibold text-indigo-600 hover:underline"
                        >
                          Assign developers
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {developers.map((dev) => (
                      <div
                        key={dev.id}
                        className="flex items-center gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5"
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
                          {getInitials(dev.full_name)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {dev.full_name}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {dev.email}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Project Tasks Panel */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-subtle lg:col-span-2">
                <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Project Tasks
                    </h3>
                    <p className="text-xs text-slate-500">
                      Deliverables scoped to this project
                    </p>
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-600"
                  >
                    <option value="">All Statuses</option>
                    {TASK_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                {tasks.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      icon={ListTodo}
                      title="No tasks in this project"
                      description={
                        canManageProjectTeam
                          ? "Create a task and assign it to one of the project's developers."
                          : "No tasks match your filter right now."
                      }
                      action={
                        canManageProjectTeam && (
                          <button
                            type="button"
                            onClick={() => setNewTaskOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            New Task
                          </button>
                        )
                      }
                    />
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {tasks.map((task) => {
                      const overdue = isTaskOverdueClient(task);
                      return (
                        <div
                          key={task.id}
                          className="flex flex-col justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-50/70 sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/tasks/${task.id}`}
                                className="truncate text-sm font-semibold text-slate-900 hover:text-indigo-600"
                              >
                                {task.title}
                              </Link>
                              <TaskStatusBadge status={task.status} />
                              <PriorityBadge priority={task.priority} />
                              {overdue && <OverdueBadge />}
                            </div>
                            <p className="mt-1 text-xs text-slate-500">
                              Assignee:{" "}
                              <span className="font-medium text-slate-700">
                                {task.assignee?.full_name ||
                                  task.assigned_to_name ||
                                  "Unassigned"}
                              </span>{" "}
                              · Due {formatDate(task.due_date)}
                            </p>
                          </div>

                          <Link
                            href={`/tasks/${task.id}`}
                            className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Open Task
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}

        <ProjectFormModal
          open={editProjectOpen}
          onClose={() => setEditProjectOpen(false)}
          project={project}
          onSuccess={loadData}
        />

        <ManageMembersModal
          open={membersOpen}
          onClose={() => setMembersOpen(false)}
          project={project}
          onSuccess={loadData}
        />

        <TaskFormModal
          open={newTaskOpen}
          onClose={() => setNewTaskOpen(false)}
          fixedProject={project}
          onSuccess={loadData}
        />
      </AppShell>
    </ProtectedRoute>
  );
}
