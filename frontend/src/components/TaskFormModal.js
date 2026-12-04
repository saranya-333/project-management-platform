"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { projectsApi, tasksApi } from "@/lib/api";
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  toInputDate,
} from "@/lib/constants";
import { Modal } from "@/components/Modal";
import { ErrorAlert } from "@/components/States";
import { useToast } from "@/context/ToastContext";

export function TaskFormModal({
  open,
  onClose,
  onSuccess,
  task = null,
  fixedProject = null,
}) {
  const toast = useToast();
  const isEdit = Boolean(task?.id);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [status, setStatus] = useState("Pending");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");

  const [projects, setProjects] = useState([]);
  const [projectDevs, setProjectDevs] = useState([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [loadingDevs, setLoadingDevs] = useState(false);

  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setApiError("");

    if (task) {
      setTitle(task.title || "");
      setDescription(task.description || "");
      setProjectId(
        fixedProject?.id || task.project_id || task.project?.id || ""
      );
      setAssignedTo(task.assigned_to || task.assignee?.id || "");
      setPriority(task.priority || "Medium");
      setStatus(task.status || "Pending");
      setStartDate(toInputDate(task.start_date));
      setDueDate(toInputDate(task.due_date));
    } else {
      setTitle("");
      setDescription("");
      setProjectId(fixedProject?.id || "");
      setAssignedTo("");
      setPriority("Medium");
      setStatus("Pending");
      const today = new Date().toISOString().slice(0, 10);
      setStartDate(today);
      setDueDate("");
    }
  }, [open, task, fixedProject]);

  useEffect(() => {
    if (!open) return;
    if (fixedProject) {
      setProjects([fixedProject]);
      return;
    }

    let active = true;
    async function loadProjects() {
      setLoadingProjects(true);
      try {
        const res = await projectsApi.list({ limit: 100 });
        if (active) setProjects(res?.items || []);
      } catch {
        // Handled on submit if needed
      } finally {
        if (active) setLoadingProjects(false);
      }
    }

    loadProjects();
    return () => {
      active = false;
    };
  }, [open, fixedProject]);

  useEffect(() => {
    if (!open) return;
    if (!projectId) {
      setProjectDevs([]);
      return;
    }

    if (fixedProject && fixedProject.id === projectId && Array.isArray(fixedProject.developers)) {
      setProjectDevs(fixedProject.developers);
      return;
    }

    let active = true;
    async function loadProjectDevs() {
      setLoadingDevs(true);
      try {
        const detail = await projectsApi.get(projectId);
        if (!active) return;
        const devs = detail?.developers || [];
        setProjectDevs(devs);
        setAssignedTo((prev) =>
          prev && devs.some((d) => d.id === prev) ? prev : ""
        );
      } catch {
        if (active) setProjectDevs([]);
      } finally {
        if (active) setLoadingDevs(false);
      }
    }

    loadProjectDevs();
    return () => {
      active = false;
    };
  }, [open, projectId, fixedProject]);

  const validate = () => {
    const nextErrors = {};
    if (!title.trim() || title.trim().length < 2) {
      nextErrors.title = "Task title must be at least 2 characters.";
    }
    if (!projectId) {
      nextErrors.projectId = "Please select a project.";
    }
    if (!assignedTo) {
      nextErrors.assignedTo = "Please assign a project developer.";
    }
    if (!startDate) {
      nextErrors.startDate = "Start date is required.";
    }
    if (!dueDate) {
      nextErrors.dueDate = "Due date is required.";
    } else if (startDate && dueDate < startDate) {
      nextErrors.dueDate = "Due date must be on or after start date.";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError("");
    if (!validate()) return;

    setSubmitting(true);
    try {
      let saved;
      if (isEdit) {
        saved = await tasksApi.update(task.id, {
          title: title.trim(),
          description: description.trim(),
          assigned_to: assignedTo,
          priority,
          status,
          start_date: startDate,
          due_date: dueDate,
        });
        toast.success("Task updated successfully.");
      } else {
        saved = await tasksApi.create({
          title: title.trim(),
          description: description.trim(),
          project_id: projectId,
          assigned_to: assignedTo,
          priority,
          start_date: startDate,
          due_date: dueDate,
        });
        toast.success("Task created and assigned.");
      }
      onSuccess?.(saved);
      onClose?.();
    } catch (err) {
      setApiError(err.message || "Failed to save task.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? undefined : onClose}
      title={isEdit ? "Edit Task" : "Create New Task"}
      description={
        isEdit
          ? "Modify task assignment, priority, status, or schedule."
          : "Assign a task to a developer within the selected project."
      }
      maxWidth="max-w-xl"
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="task-form"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-subtle hover:bg-indigo-700 disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {isEdit ? "Save Changes" : "Create Task"}
          </button>
        </>
      }
    >
      <form id="task-form" onSubmit={handleSubmit} className="space-y-4">
        {apiError && <ErrorAlert title="Unable to save task" message={apiError} />}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Task Title <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Implement JWT refresh rotation"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600"
          />
          {errors.title && (
            <p className="mt-1 text-xs text-rose-600">{errors.title}</p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Description
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe acceptance criteria and implementation notes..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Project <span className="text-rose-500">*</span>
            </label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              disabled={isEdit || Boolean(fixedProject) || loadingProjects}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 disabled:bg-slate-100 disabled:text-slate-600"
            >
              <option value="">
                {loadingProjects ? "Loading projects..." : "Select Project"}
              </option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {errors.projectId && (
              <p className="mt-1 text-xs text-rose-600">{errors.projectId}</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Assign Developer <span className="text-rose-500">*</span>
            </label>
            <select
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              disabled={!projectId || loadingDevs}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 disabled:bg-slate-100 disabled:text-slate-500"
            >
              <option value="">
                {!projectId
                  ? "Select a project first"
                  : loadingDevs
                  ? "Loading team members..."
                  : projectDevs.length === 0
                  ? "No developers assigned to project"
                  : "Select Developer"}
              </option>
              {projectDevs.map((dev) => (
                <option key={dev.id} value={dev.id}>
                  {dev.full_name} ({dev.email})
                </option>
              ))}
            </select>
            {errors.assignedTo && (
              <p className="mt-1 text-xs text-rose-600">{errors.assignedTo}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Priority
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
            >
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          {isEdit ? (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Initial Status
              </label>
              <input
                type="text"
                readOnly
                value="Pending"
                className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Start Date <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
            />
            {errors.startDate && (
              <p className="mt-1 text-xs text-rose-600">{errors.startDate}</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Due Date <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={dueDate}
              min={startDate || undefined}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
            />
            {errors.dueDate && (
              <p className="mt-1 text-xs text-rose-600">{errors.dueDate}</p>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
}
