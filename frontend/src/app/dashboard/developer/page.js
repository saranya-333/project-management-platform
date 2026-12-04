"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  ListTodo,
  Play,
  RefreshCw,
  Send,
} from "lucide-react";
import { dashboardApi, tasksApi } from "@/lib/api";
import {
  ROLES,
  formatDate,
  isTaskOverdueClient,
} from "@/lib/constants";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AppShell } from "@/components/AppShell";
import { StatCard } from "@/components/StatCard";
import {
  PriorityBreakdownChart,
  TaskStatusChart,
} from "@/components/DashboardCharts";
import {
  OverdueBadge,
  PriorityBadge,
  TaskStatusBadge,
} from "@/components/Badges";
import { DashboardSkeleton, ErrorAlert } from "@/components/States";
import { useToast } from "@/context/ToastContext";

export default function DeveloperDashboardPage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [upcomingTasks, setUpcomingTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [dashRes, tasksRes] = await Promise.all([
        dashboardApi.developer(),
        tasksApi.list({
          limit: 8,
          sort_by: "due_date",
          sort_order: "asc",
        }),
      ]);
      setData(dashRes);
      setUpcomingTasks(tasksRes?.items || []);
    } catch (err) {
      setError(err.message || "Failed to load Developer dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleQuickTransition = async (taskId, nextStatus) => {
    setUpdatingId(taskId);
    try {
      await tasksApi.updateStatus(taskId, nextStatus);
      toast.success(`Task moved to ${nextStatus}.`);
      await loadDashboard();
    } catch (err) {
      toast.error(err.message || "Unable to update task status.");
    } finally {
      setUpdatingId(null);
    }
  };

  const statusCounts = data?.status_counts || {};
  const tasksList =
    upcomingTasks.length > 0 ? upcomingTasks : data?.upcoming_tasks || [];

  return (
    <ProtectedRoute allowedRoles={[ROLES.DEVELOPER]}>
      <AppShell
        title="My Developer Workspace"
        subtitle="Track your assigned tasks, deadlines, and sprint progress."
        breadcrumbs={[{ label: "Dashboard" }, { label: "Developer" }]}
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
              View All Tasks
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
            {/* Personal KPIs */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Assigned Tasks"
                value={data?.total_tasks ?? 0}
                subtext={`Across ${data?.total_projects ?? 0} projects`}
                icon={ListTodo}
                tone="indigo"
              />
              <StatCard
                label="In Progress / Review"
                value={
                  Number(statusCounts.in_progress ?? 0) +
                  Number(statusCounts.in_review ?? 0)
                }
                subtext={`${statusCounts.pending ?? 0} pending to start`}
                icon={Clock}
                tone="amber"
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
                subtext="Past due date and incomplete"
                icon={AlertTriangle}
                tone={Number(data?.overdue_tasks ?? 0) > 0 ? "rose" : "emerald"}
              />
            </div>

            {/* Recharts */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <TaskStatusChart
                statusCounts={statusCounts}
                completionPercentage={data?.completion_percentage ?? 0}
                title="My Task Status Breakdown"
                subtitle="Your current workload across stages"
              />
              <PriorityBreakdownChart
                priorityBreakdown={data?.priority_breakdown || {}}
                title="My Tasks by Priority"
                subtitle="Focus on Critical and High priority deliverables first"
              />
            </div>

            {/* Upcoming & Overdue Tasks */}
            <div className="rounded-xl border border-slate-200 bg-white shadow-subtle">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Upcoming & Active Tasks
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Sorted by earliest due date — start work or submit completed
                    tasks for review
                  </p>
                </div>
                <Link
                  href="/tasks"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  All tasks <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {tasksList.length === 0 ? (
                <div className="px-5 py-10 text-center text-xs text-slate-500">
                  You have no tasks assigned right now. Check{" "}
                  <Link
                    href="/projects"
                    className="font-semibold text-indigo-600 hover:underline"
                  >
                    Projects
                  </Link>{" "}
                  for team memberships.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {tasksList.map((task) => {
                    const overdue = isTaskOverdueClient(task);
                    const busy = updatingId === task.id;
                    return (
                      <div
                        key={task.id}
                        className="flex flex-col justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-50/80 sm:flex-row sm:items-center"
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
                          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <FolderKanban className="h-3.5 w-3.5 text-slate-400" />
                              {task.project?.name ||
                                task.project_name ||
                                "Project"}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 ${
                                overdue ? "font-semibold text-rose-600" : ""
                              }`}
                            >
                              <Calendar className="h-3.5 w-3.5" />
                              Due {formatDate(task.due_date)}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {task.status === "Pending" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleQuickTransition(task.id, "In Progress")
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-subtle hover:bg-indigo-700 disabled:opacity-50"
                            >
                              <Play className="h-3 w-3" />
                              Start Work
                            </button>
                          )}
                          {task.status === "In Progress" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleQuickTransition(task.id, "In Review")
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-subtle hover:bg-amber-700 disabled:opacity-50"
                            >
                              <Send className="h-3 w-3" />
                              Submit for Review
                            </button>
                          )}
                          <Link
                            href={`/tasks/${task.id}`}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Details
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </AppShell>
    </ProtectedRoute>
  );
}
