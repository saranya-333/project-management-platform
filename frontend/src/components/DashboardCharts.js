"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  PRIORITY_CHART_COLORS,
  STATUS_CHART_COLORS,
} from "@/lib/constants";

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      {label && <p className="mb-1 font-semibold text-slate-800">{label}</p>}
      {payload.map((entry, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: entry.color || entry.payload?.fill || "#4f46e5" }}
            />
            {entry.name}
          </span>
          <span className="font-semibold text-slate-900 tabular-nums">
            {entry.value}
          </span>
        </div>
      ))}
    </div>
  );
}

export function TaskStatusChart({
  statusCounts = {},
  completionPercentage = 0,
  title = "Task Status Distribution",
  subtitle = "Real-time breakdown across workflow stages",
}) {
  const data = [
    {
      name: "Pending",
      value: Number(statusCounts.pending ?? statusCounts.Pending ?? 0),
      fill: STATUS_CHART_COLORS.Pending,
    },
    {
      name: "In Progress",
      value: Number(
        statusCounts.in_progress ?? statusCounts["In Progress"] ?? 0
      ),
      fill: STATUS_CHART_COLORS["In Progress"],
    },
    {
      name: "In Review",
      value: Number(statusCounts.in_review ?? statusCounts["In Review"] ?? 0),
      fill: STATUS_CHART_COLORS["In Review"],
    },
    {
      name: "Completed",
      value: Number(statusCounts.completed ?? statusCounts.Completed ?? 0),
      fill: STATUS_CHART_COLORS.Completed,
    },
  ];

  const total = data.reduce((acc, item) => acc + item.value, 0);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-subtle">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 tabular-nums">
          {total} total
        </span>
      </div>

      {total === 0 ? (
        <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500">
          No tasks available to chart yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-5">
          <div className="relative h-60 sm:col-span-3">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={84}
                  paddingAngle={2}
                  stroke="#ffffff"
                  strokeWidth={2}
                >
                  {data.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-bold text-slate-900 tabular-nums">
                {Math.round(Number(completionPercentage || 0))}%
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                Complete
              </span>
            </div>
          </div>

          <div className="space-y-2.5 sm:col-span-2">
            {data.map((item) => {
              const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
              return (
                <div
                  key={item.name}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                >
                  <span className="flex items-center gap-2 font-medium text-slate-700">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: item.fill }}
                    />
                    {item.name}
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {item.value}{" "}
                    <span className="font-normal text-slate-400">({pct}%)</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function PriorityBreakdownChart({
  priorityBreakdown = {},
  title = "Tasks by Priority",
  subtitle = "Distribution across Low, Medium, High, and Critical priorities",
}) {
  const data = [
    {
      name: "Low",
      count: Number(priorityBreakdown.Low ?? priorityBreakdown.low ?? 0),
      fill: PRIORITY_CHART_COLORS.Low,
    },
    {
      name: "Medium",
      count: Number(priorityBreakdown.Medium ?? priorityBreakdown.medium ?? 0),
      fill: PRIORITY_CHART_COLORS.Medium,
    },
    {
      name: "High",
      count: Number(priorityBreakdown.High ?? priorityBreakdown.high ?? 0),
      fill: PRIORITY_CHART_COLORS.High,
    },
    {
      name: "Critical",
      count: Number(
        priorityBreakdown.Critical ?? priorityBreakdown.critical ?? 0
      ),
      fill: PRIORITY_CHART_COLORS.Critical,
    },
  ];

  const total = data.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-subtle">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 tabular-nums">
          {total} tasks
        </span>
      </div>

      {total === 0 ? (
        <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500">
          No priority data available yet.
        </div>
      ) : (
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 10, right: 16, left: -12, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e2e8f0"
              />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={{ fill: "#475569", fontSize: 12 }}
              />
              <YAxis
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={{ fill: "#64748b", fontSize: 12 }}
              />
              <Tooltip
                cursor={{ fill: "#f8fafc" }}
                content={<CustomTooltip />}
              />
              <Bar
                dataKey="count"
                name="Tasks"
                radius={[6, 6, 0, 0]}
                maxBarSize={48}
              >
                {data.map((entry) => (
                  <Cell key={entry.name} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function WorkloadBarChart({
  workload = [],
  title = "Developer Workload",
  subtitle = "Assigned vs completed tasks per developer",
}) {
  const data = (workload || []).slice(0, 8).map((item) => ({
    name: item.full_name || "Developer",
    Assigned: Number(item.assigned_tasks || 0),
    Completed: Number(item.completed_tasks || 0),
    Overdue: Number(item.overdue_tasks || 0),
  }));

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-subtle">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500">
          No developer workload data available yet.
        </div>
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 4, right: 20, left: 12, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                horizontal={false}
                stroke="#e2e8f0"
              />
              <XAxis
                type="number"
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={{ fill: "#64748b", fontSize: 12 }}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={110}
                axisLine={false}
                tickLine={false}
                tick={{ fill: "#334155", fontSize: 12 }}
              />
              <Tooltip
                cursor={{ fill: "#f8fafc" }}
                content={<CustomTooltip />}
              />
              <Legend
                wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
              />
              <Bar
                dataKey="Assigned"
                fill="#4f46e5"
                radius={[0, 4, 4, 0]}
                barSize={10}
              />
              <Bar
                dataKey="Completed"
                fill="#059669"
                radius={[0, 4, 4, 0]}
                barSize={10}
              />
              <Bar
                dataKey="Overdue"
                fill="#dc2626"
                radius={[0, 4, 4, 0]}
                barSize={10}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
