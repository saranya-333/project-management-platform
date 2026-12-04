"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  ListTodo,
  RefreshCw,
  Users,
} from "lucide-react";
import { dashboardApi } from "@/lib/api";
import { ROLES, formatDateTime } from "@/lib/constants";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AppShell } from "@/components/AppShell";
import { StatCard } from "@/components/StatCard";
import {
  PriorityBreakdownChart,
  TaskStatusChart,
  WorkloadBarChart,
} from "@/components/DashboardCharts";
import { DashboardSkeleton, ErrorAlert } from "@/components/States";
import { RoleBadge } from "@/components/Badges";

export default function AdminDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await dashboardApi.admin();
      setData(res);
    } catch (err) {
      setError(err.message || "Failed to load Admin analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const statusCounts = data?.status_counts || {};
  const projectProgress = data?.project_progress || [];
  const teamWorkload = data?.team_workload || [];
  const recentActivities = data?.recent_activities || [];

  return (
    <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
      <AppShell
        title="Admin Overview"
        subtitle="Organization-wide project delivery, task health, and team performance."
        breadcrumbs={[{ label: "Dashboard" }, { label: "Admin" }]}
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
              href="/users"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-subtle hover:bg-slate-50"
            >
              <Users className="h-3.5 w-3.5" />
              Manage Users
            </Link>
            <Link
              href="/projects"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-subtle hover:bg-indigo-700"
            >
              <FolderKanban className="h-3.5 w-3.5" />
              All Projects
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
            {/* Primary KPI Row */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Total Projects"
                value={data?.total_projects ?? 0}
                subtext="Across all statuses"
                icon={FolderKanban}
                tone="indigo"
              />
              <StatCard
                label="Total Tasks"
                value={data?.total_tasks ?? 0}
                subtext={`${statusCounts.pending ?? 0} pending · ${
                  statusCounts.in_progress ?? 0
                } active`}
                icon={ListTodo}
                tone="slate"
              />
              <StatCard
                label="Completion Rate"
                value={`${Math.round(Number(data?.completion_percentage ?? 0))}%`}
                subtext={`${statusCounts.completed ?? 0} completed · ${
                  statusCounts.in_review ?? 0
                } in review`}
                icon={CheckCircle2}
                tone="emerald"
              />
              <StatCard
                label="Overdue Tasks"
                value={data?.overdue_tasks ?? 0}
                subtext="Require immediate attention"
                icon={AlertTriangle}
                tone={Number(data?.overdue_tasks ?? 0) > 0 ? "rose" : "emerald"}
              />
            </div>

            {/* Stage Mini Strip */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Pending", val: statusCounts.pending ?? 0, dot: "bg-slate-400" },
                { label: "In Progress", val: statusCounts.in_progress ?? 0, dot: "bg-indigo-600" },
                { label: "In Review", val: statusCounts.in_review ?? 0, dot: "bg-amber-500" },
                { label: "Completed", val: statusCounts.completed ?? 0, dot: "bg-emerald-600" },
              ].map((s) => (
                <div
                  key={s.label}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-subtle"
                >
                  <span className="flex items-center gap-2 text-xs font-medium text-slate-600">
                    <span className={`h-2 w-2 rounded-full ${s.dot}`} />
                    {s.label}
                  </span>
                  <span className="text-sm font-semibold text-slate-900 tabular-nums">
                    {s.val}
                  </span>
                </div>
              ))}
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <TaskStatusChart
                statusCounts={statusCounts}
                completionPercentage={data?.completion_percentage ?? 0}
              />
              <PriorityBreakdownChart
                priorityBreakdown={data?.priority_breakdown || {}}
              />
            </div>

            {/* Team Workload Chart + Project Completion Table */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <WorkloadBarChart workload={teamWorkload} />

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-subtle">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Project Completion Progress
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Task completion ratio per project
                    </p>
                  </div>
                  <Link
                    href="/projects"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    View all <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {projectProgress.length === 0 ? (
                  <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500">
                    No projects created yet.
                  </div>
                ) : (
                  <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
                    {projectProgress.map((proj) => {
                      const pct = Math.round(
                        Number(proj.completion_percentage || 0)
                      );
                      return (
                        <Link
                          key={proj.project_id}
                          href={`/projects/${proj.project_id}`}
                          className="block rounded-lg border border-slate-100 bg-slate-50/60 p-3 transition hover:border-indigo-200 hover:bg-indigo-50/30"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-semibold text-slate-800">
                              {proj.name}
                            </span>
                            <span className="shrink-0 font-medium text-slate-600 tabular-nums">
                              {proj.completed_tasks}/{proj.total_tasks} tasks ({pct}%)
                            </span>
                          </div>
                          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-indigo-600 transition-all"
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Team Workload Detail Table & Recent Activity */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-subtle lg:col-span-2">
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Team Workload Breakdown
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Developer task capacity and overdue items
                    </p>
                  </div>
                </div>
                {teamWorkload.length === 0 ? (
                  <p className="px-5 py-10 text-center text-xs text-slate-500">
                    No developer workload records yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-5 py-3">Developer</th>
                          <th className="px-5 py-3 text-right">Assigned</th>
                          <th className="px-5 py-3 text-right">Completed</th>
                          <th className="px-5 py-3 text-right">Overdue</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {teamWorkload.map((member) => (
                          <tr
                            key={member.user_id}
                            className="hover:bg-slate-50/80"
                          >
                            <td className="px-5 py-3 font-medium text-slate-900">
                              {member.full_name}
                            </td>
                            <td className="px-5 py-3 text-right text-slate-700 tabular-nums">
                              {member.assigned_tasks}
                            </td>
                            <td className="px-5 py-3 text-right font-medium text-emerald-700 tabular-nums">
                              {member.completed_tasks}
                            </td>
                            <td className="px-5 py-3 text-right tabular-nums">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 font-semibold ${
                                  Number(member.overdue_tasks) > 0
                                    ? "bg-rose-50 text-rose-700"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {member.overdue_tasks}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-subtle">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Recent Activity
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Latest task workflow updates
                    </p>
                  </div>
                  <Clock className="h-4 w-4 text-slate-400" />
                </div>

                {recentActivities.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 py-10 text-center">
                    <p className="text-xs text-slate-500">
                      Task activity logs appear here as status and assignment
                      changes occur.
                    </p>
                    <Link
                      href="/tasks"
                      className="mt-3 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      Browse tasks
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {recentActivities.slice(0, 6).map((act) => (
                      <div
                        key={act.id}
                        className="rounded-lg border border-slate-100 bg-slate-50/60 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800">
                            {act.user?.full_name || "System"}
                          </span>
                          {act.user?.role && <RoleBadge role={act.user.role} />}
                        </div>
                        <p className="mt-1 text-slate-600">
                          {act.action_type}{" "}
                          {act.new_value ? `→ ${act.new_value}` : ""}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400">
                          {formatDateTime(act.created_at)}
                        </p>
                      </div>
                    ))}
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
