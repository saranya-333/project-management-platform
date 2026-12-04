"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FolderKanban,
  ListTodo,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { dashboardApi, tasksApi } from "@/lib/api";
import { ROLES, formatDate, formatDateTime } from "@/lib/constants";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AppShell } from "@/components/AppShell";
import { StatCard } from "@/components/StatCard";
import {
  PriorityBreakdownChart,
  TaskStatusChart,
  WorkloadBarChart,
} from "@/components/DashboardCharts";
import { PriorityBadge } from "@/components/Badges";
import { DashboardSkeleton, ErrorAlert } from "@/components/States";
import { useToast } from "@/context/ToastContext";

export default function ManagerDashboardPage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [reviewTasks, setReviewTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionTaskId, setActionTaskId] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [dashRes, reviewRes] = await Promise.all([
        dashboardApi.manager(),
        tasksApi.list({ status: "In Review", limit: 8, sort_by: "due_date", sort_order: "asc" }),
      ]);
      setData(dashRes);
      setReviewTasks(reviewRes?.items || []);
    } catch (err) {
      setError(err.message || "Failed to load Project Manager dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleReviewAction = async (taskId, nextStatus) => {
    setActionTaskId(taskId);
    try {
      await tasksApi.updateStatus(taskId, nextStatus);
      toast.success(
        nextStatus === "Completed"
          ? "Task approved and marked Completed."
          : "Changes requested; task moved back to In Progress."
      );
      await loadDashboard();
    } catch (err) {
      toast.error(err.message || "Unable to update task status.");
    } finally {
      setActionTaskId(null);
    }
  };

  const statusCounts = data?.status_counts || {};
  const projectProgress = data?.project_progress || [];
  const teamWorkload = data?.team_workload || [];
  const recentActivities = data?.recent_activities || [];

  return (
    <ProtectedRoute allowedRoles={[ROLES.PROJECT_MANAGER]}>
      <AppShell
        title="Project Manager Overview"
        subtitle="Track assigned projects, review completed work, and balance developer workload."
        breadcrumbs={[{ label: "Dashboard" }, { label: "Project Manager" }]}
        actions={
          <>
            <button
              type="button"
              onClick={loadDashboard}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-subtle hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <Link
              href="/tasks"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-subtle hover:bg-indigo-700"
            >
              <ListTodo className="h-3.5 w-3.5" />
              Manage Tasks
            </Link>
          </>
        }
      >
        {loading ? (
          <DashboardSkeleton />
        ) : error ? (
          <ErrorAlert
            title="Unable to load dashboard"
            message={error}
            onRetry={loadDashboard}
          />
        ) : (
          <div className="space-y-6">
            {/* KPI Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Assigned Projects"
                value={data?.total_projects ?? 0}
                subtext="Projects under your management"
                icon={FolderKanban}
                tone="indigo"
              />
              <StatCard
                label="Total Tasks"
                value={data?.total_tasks ?? 0}
                subtext={`${statusCounts.in_progress ?? 0} in progress · ${
                  statusCounts.in_review ?? 0
                } in review`}
                icon={ListTodo}
                tone="slate"
              />
              <StatCard
                label="Completion Rate"
                value={`${Math.round(Number(data?.completion_percentage ?? 0))}%`}
                subtext={`${statusCounts.completed ?? 0} tasks completed`}
                icon={CheckCircle2}
                tone="emerald"
              />
              <StatCard
                label="Overdue Tasks"
                value={data?.overdue_tasks ?? 0}
                subtext="Across your managed projects"
                icon={AlertTriangle}
                tone={Number(data?.overdue_tasks ?? 0) > 0 ? "rose" : "emerald"}
              />
            </div>

            {/* Tasks Awaiting Review Quick-Action Panel */}
            <div className="rounded-xl border border-slate-200 bg-white shadow-subtle">
              <div className="flex flex-col justify-between gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                    <ClipboardCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Tasks Awaiting Review
                    </h3>
                    <p className="text-xs text-slate-500">
                      Approve submitted developer work or request changes
                    </p>
                  </div>
                </div>
                <Link
                  href="/tasks?status=In%20Review"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  View all in queue <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {reviewTasks.length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-slate-500">
                  All caught up! No tasks are currently waiting in{" "}
                  <span className="font-semibold text-slate-700">In Review</span>.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {reviewTasks.map((task) => {
                    const busy = actionTaskId === task.id;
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
                            <PriorityBadge priority={task.priority} />
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {task.project?.name || task.project_name || "Project"} ·
                            Assignee:{" "}
                            <span className="font-medium text-slate-700">
                              {task.assignee?.full_name ||
                                task.assigned_to_name ||
                                "Developer"}
                            </span>{" "}
                            · Due {formatDate(task.due_date)}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleReviewAction(task.id, "In Progress")
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Request Changes
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleReviewAction(task.id, "Completed")
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-subtle hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <TaskStatusChart
                statusCounts={statusCounts}
                completionPercentage={data?.completion_percentage ?? 0}
                subtitle="Across your managed projects"
              />
              <PriorityBreakdownChart
                priorityBreakdown={data?.priority_breakdown || {}}
              />
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <WorkloadBarChart
                workload={teamWorkload}
                subtitle="Workload of developers across your projects"
              />

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-subtle">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Managed Projects Progress
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Completion status by project
                    </p>
                  </div>
                  <Link
                    href="/projects"
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    Open projects
                  </Link>
                </div>

                {projectProgress.length === 0 ? (
                  <p className="py-12 text-center text-xs text-slate-500">
                    No projects assigned to you yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {projectProgress.map((proj) => {
                      const pct = Math.round(
                        Number(proj.completion_percentage || 0)
                      );
                      return (
                        <Link
                          key={proj.project_id}
                          href={`/projects/${proj.project_id}`}
                          className="block rounded-lg border border-slate-100 bg-slate-50/70 p-3 transition hover:border-indigo-200"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="truncate font-semibold text-slate-800">
                              {proj.name}
                            </span>
                            <span className="font-medium text-slate-600 tabular-nums">
                              {proj.completed_tasks}/{proj.total_tasks} ({pct}%)
                            </span>
                          </div>
                          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-indigo-600"
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}

                {recentActivities.length > 0 && (
                  <div className="mt-5 border-t border-slate-200 pt-4">
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Recent Activity
                    </h4>
                    <div className="space-y-2">
                      {recentActivities.slice(0, 3).map((act) => (
                        <div
                          key={act.id}
                          className="flex items-center justify-between text-xs text-slate-600"
                        >
                          <span className="truncate">
                            <span className="font-medium text-slate-800">
                              {act.user?.full_name || "User"}
                            </span>{" "}
                            {act.action_type}{" "}
                            {act.new_value ? `→ ${act.new_value}` : ""}
                          </span>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            {formatDateTime(act.created_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </AppShell>
    </ProtectedRoute>
  );
}
