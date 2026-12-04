"use client";

import { AlertTriangle } from "lucide-react";
import { PROJECT_STATUS_LABELS, ROLE_LABELS } from "@/lib/constants";

const ROLE_STYLES = {
  admin: "bg-indigo-50 text-indigo-700 border-indigo-200",
  project_manager: "bg-slate-100 text-slate-700 border-slate-300",
  developer: "bg-sky-50 text-sky-700 border-sky-200",
};

const PROJECT_STATUS_STYLES = {
  planned: "bg-slate-100 text-slate-700 border-slate-200",
  active: "bg-indigo-50 text-indigo-700 border-indigo-200",
  on_hold: "bg-amber-50 text-amber-700 border-amber-200",
  completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

const TASK_STATUS_STYLES = {
  Pending: "bg-slate-100 text-slate-700 border-slate-200",
  "In Progress": "bg-indigo-50 text-indigo-700 border-indigo-200",
  "In Review": "bg-amber-50 text-amber-700 border-amber-200",
  Completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

const TASK_STATUS_DOT = {
  Pending: "bg-slate-400",
  "In Progress": "bg-indigo-600",
  "In Review": "bg-amber-500",
  Completed: "bg-emerald-600",
};

const PRIORITY_STYLES = {
  Low: "bg-slate-50 text-slate-600 border-slate-200",
  Medium: "bg-sky-50 text-sky-700 border-sky-200",
  High: "bg-amber-50 text-amber-700 border-amber-200",
  Critical: "bg-rose-50 text-rose-700 border-rose-200",
};

export function RoleBadge({ role, className = "" }) {
  const style = ROLE_STYLES[role] || "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${style} ${className}`}
    >
      {ROLE_LABELS[role] || role || "Unknown"}
    </span>
  );
}

export function ProjectStatusBadge({ status, className = "" }) {
  const style =
    PROJECT_STATUS_STYLES[status] ||
    "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${style} ${className}`}
    >
      {PROJECT_STATUS_LABELS[status] || status || "Unknown"}
    </span>
  );
}

export function TaskStatusBadge({ status, className = "" }) {
  const style =
    TASK_STATUS_STYLES[status] || "bg-slate-100 text-slate-700 border-slate-200";
  const dot = TASK_STATUS_DOT[status] || "bg-slate-400";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${style} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {status || "Pending"}
    </span>
  );
}

export function PriorityBadge({ priority, className = "" }) {
  const style =
    PRIORITY_STYLES[priority] || "bg-slate-50 text-slate-600 border-slate-200";
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${style} ${className}`}
    >
      {priority || "Medium"}
    </span>
  );
}

export function OverdueBadge({ className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ${className}`}
    >
      <AlertTriangle className="h-3 w-3" />
      Overdue
    </span>
  );
}

export function ActiveStatusBadge({ isActive }) {
  return isActive ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
      Active
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
      <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
      Inactive
    </span>
  );
}
