export const ROLES = {
  ADMIN: "admin",
  PROJECT_MANAGER: "project_manager",
  DEVELOPER: "developer",
};

export const ROLE_OPTIONS = [
  { value: ROLES.ADMIN, label: "Admin" },
  { value: ROLES.PROJECT_MANAGER, label: "Project Manager" },
  { value: ROLES.DEVELOPER, label: "Developer" },
];

export const ROLE_LABELS = {
  admin: "Admin",
  project_manager: "Project Manager",
  developer: "Developer",
};

export const ROLE_DASHBOARD_MAP = {
  admin: "/dashboard/admin",
  project_manager: "/dashboard/manager",
  developer: "/dashboard/developer",
};

export const PROJECT_STATUSES = [
  { value: "planned", label: "Planned" },
  { value: "active", label: "Active" },
  { value: "on_hold", label: "On Hold" },
  { value: "completed", label: "Completed" },
];

export const PROJECT_STATUS_LABELS = {
  planned: "Planned",
  active: "Active",
  on_hold: "On Hold",
  completed: "Completed",
};

export const TASK_STATUSES = [
  "Pending",
  "In Progress",
  "In Review",
  "Completed",
];

export const TASK_PRIORITIES = ["Low", "Medium", "High", "Critical"];

export const STATUS_CHART_COLORS = {
  Pending: "#94a3b8",
  "In Progress": "#4f46e5",
  "In Review": "#d97706",
  Completed: "#059669",
};

export const PRIORITY_CHART_COLORS = {
  Low: "#94a3b8",
  Medium: "#4f46e5",
  High: "#d97706",
  Critical: "#dc2626",
};

export function getDashboardPathForRole(role) {
  return ROLE_DASHBOARD_MAP[role] || "/dashboard/developer";
}

export function formatDate(dateStr) {
  if (!dateStr) return "—";
  try {
    const parsed = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

export function formatDateTime(dateStr) {
  if (!dateStr) return "—";
  try {
    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return dateStr;
  }
}

export function getInitials(name) {
  if (!name) return "?";
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function isTaskOverdueClient(task) {
  if (!task) return false;
  if (typeof task.is_overdue === "boolean") return task.is_overdue;
  if (!task.due_date || task.status === "Completed") return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(
    task.due_date.includes("T") ? task.due_date : `${task.due_date}T00:00:00`
  );
  return due < today;
}

export function toInputDate(dateStr) {
  if (!dateStr) return "";
  return String(dateStr).slice(0, 10);
}
