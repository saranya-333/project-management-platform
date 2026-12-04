"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Edit2,
  FolderKanban,
  Loader2,
  MessageSquare,
  Play,
  RotateCcw,
  Send,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { tasksApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import {
  ROLES,
  formatDate,
  formatDateTime,
  getInitials,
  isTaskOverdueClient,
} from "@/lib/constants";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AppShell } from "@/components/AppShell";
import {
  OverdueBadge,
  PriorityBadge,
  RoleBadge,
  TaskStatusBadge,
} from "@/components/Badges";
import { ConfirmDialog } from "@/components/Modal";
import { TaskFormModal } from "@/components/TaskFormModal";
import { DashboardSkeleton, ErrorAlert } from "@/components/States";

export default function TaskDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();

  const [task, setTask] = useState(null);
  const [comments, setComments] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [statusUpdating, setStatusUpdating] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [commentError, setCommentError] = useState("");
  const [postingComment, setPostingComment] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadTaskDetails = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError("");
    try {
      const [taskRes, commentsRes, activitiesRes] = await Promise.all([
        tasksApi.get(id),
        tasksApi.listComments(id, { page: 1, limit: 50 }),
        tasksApi.listActivities(id, { page: 1, limit: 50 }),
      ]);
      setTask(taskRes);
      setComments(commentsRes?.items || []);
      setActivities(activitiesRes?.items || []);
    } catch (err) {
      setError(err.message || "Unable to load task details.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadTaskDetails();
  }, [loadTaskDetails]);

  const handleStatusChange = async (nextStatus) => {
    if (!task) return;
    setStatusUpdating(true);
    try {
      await tasksApi.updateStatus(task.id, nextStatus);
      toast.success(`Task status updated to "${nextStatus}".`);
      await loadTaskDetails();
    } catch (err) {
      toast.error(err.message || "Failed to update task status.");
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    setCommentError("");
    if (!commentText.trim()) {
      setCommentError("Please write a comment before submitting.");
      return;
    }

    setPostingComment(true);
    try {
      await tasksApi.addComment(task.id, commentText.trim());
      setCommentText("");
      toast.success("Comment posted.");
      await loadTaskDetails();
    } catch (err) {
      setCommentError(err.message || "Failed to post comment.");
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteTask = async () => {
    if (!task) return;
    setDeleting(true);
    try {
      await tasksApi.remove(task.id);
      toast.success("Task deleted.");
      router.replace("/tasks");
    } catch (err) {
      toast.error(err.message || "Failed to delete task.");
      setDeleting(false);
    }
  };

  const isAdminOrPM =
    user?.role === ROLES.ADMIN || user?.role === ROLES.PROJECT_MANAGER;
  const isDeveloper = user?.role === ROLES.DEVELOPER;
  const overdue = isTaskOverdueClient(task);

  const renderStatusActions = () => {
    if (!task) return null;
    const s = task.status;

    if (isDeveloper) {
      if (s === "Pending") {
        return (
          <button
            type="button"
            disabled={statusUpdating}
            onClick={() => handleStatusChange("In Progress")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-subtle hover:bg-indigo-700 disabled:opacity-50"
          >
            {statusUpdating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            Start Work
          </button>
        );
      }
      if (s === "In Progress") {
        return (
          <button
            type="button"
            disabled={statusUpdating}
            onClick={() => handleStatusChange("In Review")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-subtle hover:bg-amber-700 disabled:opacity-50"
          >
            {statusUpdating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Submit for Review
          </button>
        );
      }
      if (s === "In Review") {
        return (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
            <Clock className="h-3.5 w-3.5" />
            Submitted — awaiting PM approval
          </span>
        );
      }
      return (
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          <Check className="h-3.5 w-3.5" />
          Approved & Completed
        </span>
      );
    }

    if (isAdminOrPM) {
      return (
        <div className="flex flex-wrap items-center gap-2">
          {s === "Pending" && (
            <button
              type="button"
              disabled={statusUpdating}
              onClick={() => handleStatusChange("In Progress")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-subtle hover:bg-indigo-700 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              Move to In Progress
            </button>
          )}
          {s === "In Progress" && (
            <>
              <button
                type="button"
                disabled={statusUpdating}
                onClick={() => handleStatusChange("In Review")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                Move to Review
              </button>
              <button
                type="button"
                disabled={statusUpdating}
                onClick={() => handleStatusChange("Completed")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-subtle hover:bg-emerald-700 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                Mark Completed
              </button>
            </>
          )}
          {s === "In Review" && (
            <>
              <button
                type="button"
                disabled={statusUpdating}
                onClick={() => handleStatusChange("In Progress")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Request Changes
              </button>
              <button
                type="button"
                disabled={statusUpdating}
                onClick={() => handleStatusChange("Completed")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-subtle hover:bg-emerald-700 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                Approve & Complete
              </button>
            </>
          )}
          {s === "Completed" && (
            <button
              type="button"
              disabled={statusUpdating}
              onClick={() => handleStatusChange("In Progress")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reopen Task
            </button>
          )}
        </div>
      );
    }

    return null;
  };

  return (
    <ProtectedRoute>
      <AppShell
        title={task?.title || "Task Details"}
        breadcrumbs={[
          { label: "Tasks", href: "/tasks" },
          { label: task ? `#${String(task.id).slice(0, 8)}` : "Detail" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/tasks"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Tasks
            </Link>
            {isAdminOrPM && task && (
              <>
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </>
            )}
          </div>
        }
      >
        {loading ? (
          <DashboardSkeleton />
        ) : error ? (
          <ErrorAlert
            title="Unable to load task"
            message={error}
            onRetry={loadTaskDetails}
          />
        ) : task ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Left 2 Columns: Task Info + Comments */}
            <div className="space-y-6 lg:col-span-2">
              {/* Main Task Card */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-subtle">
                <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-start">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                        {String(task.id).slice(0, 8)}
                      </span>
                      <TaskStatusBadge status={task.status} />
                      <PriorityBadge priority={task.priority} />
                      {overdue && <OverdueBadge />}
                    </div>
                    <h2 className="text-xl font-semibold text-slate-900">
                      {task.title}
                    </h2>
                  </div>

                  <div className="shrink-0">{renderStatusActions()}</div>
                </div>

                <div className="py-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Description
                  </h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {task.description || "No description provided for this task."}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Project
                    </p>
                    <Link
                      href={`/projects/${task.project_id || task.project?.id}`}
                      className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      <FolderKanban className="h-3.5 w-3.5" />
                      {task.project?.name || task.project_name || "Project"}
                    </Link>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Assigned Developer
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-slate-800">
                      <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                      {task.assignee?.full_name ||
                        task.assigned_to_name ||
                        "Unassigned"}
                    </p>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Start Date
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-slate-800">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      {formatDate(task.start_date)}
                    </p>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Due Date
                    </p>
                    <p
                      className={`mt-1 inline-flex items-center gap-1.5 text-xs font-semibold ${
                        overdue ? "text-rose-600" : "text-slate-800"
                      }`}
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      {formatDate(task.due_date)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 border-t border-slate-100 pt-3 text-[11px] text-slate-400">
                  <span>
                    Created by{" "}
                    <strong className="font-medium text-slate-600">
                      {task.creator?.full_name || "Manager"}
                    </strong>{" "}
                    on {formatDateTime(task.created_at)}
                  </span>
                  <span>Last updated {formatDateTime(task.updated_at)}</span>
                </div>
              </div>

              {/* Comments Section */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-subtle">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-slate-500" />
                    <h3 className="text-sm font-semibold text-slate-900">
                      Discussion & Progress Notes ({comments.length})
                    </h3>
                  </div>
                </div>

                {comments.length === 0 ? (
                  <div className="mb-5 rounded-lg border border-dashed border-slate-200 bg-slate-50/50 py-8 text-center text-xs text-slate-500">
                    No comments yet. Post a progress update or review feedback
                    below.
                  </div>
                ) : (
                  <div className="mb-6 space-y-4">
                    {comments.map((c) => {
                      const author = c.user || c.author || {};
                      return (
                        <div
                          key={c.id}
                          className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-4"
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
                            {getInitials(author.full_name)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-slate-900">
                                  {author.full_name || "Team Member"}
                                </span>
                                {author.role && (
                                  <RoleBadge role={author.role} />
                                )}
                              </div>
                              <span className="text-[11px] text-slate-400">
                                {formatDateTime(c.created_at)}
                              </span>
                            </div>
                            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                              {c.content}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <form onSubmit={handleAddComment} className="space-y-3">
                  <label className="block text-xs font-semibold text-slate-700">
                    Add Comment
                  </label>
                  <textarea
                    rows={3}
                    value={commentText}
                    onChange={(e) => {
                      setCommentText(e.target.value);
                      if (commentError) setCommentError("");
                    }}
                    placeholder="Share implementation progress, blockers, or review feedback..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600"
                  />
                  {commentError && (
                    <p className="text-xs text-rose-600">{commentError}</p>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={postingComment}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-subtle hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {postingComment ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      Post Comment
                    </button>
                  </div>
                </form>
              </div>
            </div>

            {/* Right Column: Activity History Timeline */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-subtle">
              <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                <Activity className="h-4 w-4 text-indigo-600" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Activity History
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Chronological audit trail of changes
                  </p>
                </div>
              </div>

              {activities.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  No activity events recorded yet.
                </p>
              ) : (
                <ol className="relative ml-2 space-y-5 border-l border-slate-200 pl-5">
                  {activities.map((act) => {
                    const actor = act.user || {};
                    return (
                      <li key={act.id} className="relative">
                        <span className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-indigo-600" />
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-slate-900">
                              {actor.full_name || "System"}
                            </span>
                            {actor.role && <RoleBadge role={actor.role} />}
                          </div>

                          <p className="text-xs text-slate-600">
                            <span className="font-medium text-slate-800">
                              {act.action_type}
                            </span>
                            {act.field_name ? ` (${act.field_name})` : ""}
                          </p>

                          {(act.old_value || act.new_value) && (
                            <div className="rounded-md border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                              {act.old_value && (
                                <span className="line-through text-slate-400">
                                  {act.old_value}
                                </span>
                              )}
                              {act.old_value && act.new_value && " → "}
                              {act.new_value && (
                                <span className="font-semibold text-slate-800">
                                  {act.new_value}
                                </span>
                              )}
                            </div>
                          )}

                          <p className="text-[11px] text-slate-400">
                            {formatDateTime(act.created_at)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>
        ) : null}

        <TaskFormModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          task={task}
          onSuccess={loadTaskDetails}
        />

        <ConfirmDialog
          open={deleteOpen}
          onClose={() => setDeleteOpen(false)}
          onConfirm={handleDeleteTask}
          loading={deleting}
          title="Delete Task"
          message={`Are you sure you want to permanently delete "${task?.title}"?`}
          confirmLabel="Delete Task"
        />
      </AppShell>
    </ProtectedRoute>
  );
}
