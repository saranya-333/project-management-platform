"use client";

import { useEffect, useState } from "react";
import { Loader2, Search, Check } from "lucide-react";
import { projectsApi, usersApi } from "@/lib/api";
import { PROJECT_STATUSES, toInputDate } from "@/lib/constants";
import { Modal } from "@/components/Modal";
import { ErrorAlert } from "@/components/States";
import { useToast } from "@/context/ToastContext";

export function ProjectFormModal({
  open,
  onClose,
  onSuccess,
  project = null,
}) {
  const toast = useToast();
  const isEdit = Boolean(project?.id);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("planned");
  const [managerId, setManagerId] = useState("");
  const [selectedDevs, setSelectedDevs] = useState([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [managers, setManagers] = useState([]);
  const [developers, setDevelopers] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(false);

  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setApiError("");

    if (project) {
      setName(project.name || "");
      setDescription(project.description || "");
      setStatus(project.status || "planned");
      setManagerId(project.manager_id || project.manager?.id || "");
      setSelectedDevs(
        Array.isArray(project.developers)
          ? project.developers.map((d) => d.id)
          : []
      );
      setStartDate(toInputDate(project.start_date));
      setEndDate(toInputDate(project.end_date));
    } else {
      setName("");
      setDescription("");
      setStatus("planned");
      setManagerId("");
      setSelectedDevs([]);
      const today = new Date().toISOString().slice(0, 10);
      setStartDate(today);
      setEndDate("");
    }
  }, [open, project]);

  useEffect(() => {
    if (!open) return;
    let active = true;

    async function loadUsers() {
      setLoadingOptions(true);
      try {
        const [pmRes, devRes] = await Promise.all([
          usersApi.list({ role: "project_manager", is_active: true, limit: 100 }),
          usersApi.list({ role: "developer", is_active: true, limit: 100 }),
        ]);
        if (!active) return;
        setManagers(pmRes?.items || []);
        setDevelopers(devRes?.items || []);
      } catch {
        // Fallback silently; form error handles any missing manager
      } finally {
        if (active) setLoadingOptions(false);
      }
    }

    loadUsers();
    return () => {
      active = false;
    };
  }, [open]);

  const toggleDeveloper = (devId) => {
    setSelectedDevs((prev) =>
      prev.includes(devId)
        ? prev.filter((id) => id !== devId)
        : [...prev, devId]
    );
  };

  const validate = () => {
    const nextErrors = {};
    if (!name.trim() || name.trim().length < 2) {
      nextErrors.name = "Project name must be at least 2 characters.";
    }
    if (!managerId) {
      nextErrors.managerId = "Please assign a Project Manager.";
    }
    if (!startDate) {
      nextErrors.startDate = "Start date is required.";
    }
    if (!endDate) {
      nextErrors.endDate = "End date is required.";
    } else if (startDate && endDate < startDate) {
      nextErrors.endDate = "End date must be on or after start date.";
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
        saved = await projectsApi.update(project.id, {
          name: name.trim(),
          description: description.trim(),
          status,
          manager_id: managerId,
          start_date: startDate,
          end_date: endDate,
        });
        toast.success("Project updated successfully.");
      } else {
        saved = await projectsApi.create({
          name: name.trim(),
          description: description.trim(),
          status,
          manager_id: managerId,
          developer_ids: selectedDevs,
          start_date: startDate,
          end_date: endDate,
        });
        toast.success("Project created successfully.");
      }
      onSuccess?.(saved);
      onClose?.();
    } catch (err) {
      setApiError(err.message || "Failed to save project.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? undefined : onClose}
      title={isEdit ? "Edit Project" : "Create New Project"}
      description={
        isEdit
          ? "Update project timeline, status, and leadership."
          : "Set up a new project, assign a Project Manager, and add developers."
      }
      maxWidth="max-w-xl"
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="project-form"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-subtle hover:bg-indigo-700 disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {isEdit ? "Save Changes" : "Create Project"}
          </button>
        </>
      }
    >
      <form id="project-form" onSubmit={handleSubmit} className="space-y-4">
        {apiError && <ErrorAlert title="Unable to save project" message={apiError} />}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Project Name <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Core Platform API Revamp"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600"
          />
          {errors.name && (
            <p className="mt-1 text-xs text-rose-600">{errors.name}</p>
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
            placeholder="Outline project scope, milestones, and deliverables..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Project Manager <span className="text-rose-500">*</span>
            </label>
            <select
              value={managerId}
              onChange={(e) => setManagerId(e.target.value)}
              disabled={loadingOptions}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
            >
              <option value="">
                {loadingOptions ? "Loading managers..." : "Select Project Manager"}
              </option>
              {managers.map((pm) => (
                <option key={pm.id} value={pm.id}>
                  {pm.full_name} ({pm.email})
                </option>
              ))}
            </select>
            {errors.managerId && (
              <p className="mt-1 text-xs text-rose-600">{errors.managerId}</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
            >
              {PROJECT_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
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
              End Date <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600"
            />
            {errors.endDate && (
              <p className="mt-1 text-xs text-rose-600">{errors.endDate}</p>
            )}
          </div>
        </div>

        {!isEdit && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Assign Developers ({selectedDevs.length} selected)
            </label>
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/60 p-2">
              {developers.length === 0 ? (
                <p className="px-2 py-3 text-center text-xs text-slate-500">
                  {loadingOptions
                    ? "Loading developers..."
                    : "No active developers found."}
                </p>
              ) : (
                developers.map((dev) => {
                  const checked = selectedDevs.includes(dev.id);
                  return (
                    <button
                      key={dev.id}
                      type="button"
                      onClick={() => toggleDeveloper(dev.id)}
                      className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition ${
                        checked
                          ? "bg-indigo-50 font-medium text-indigo-800"
                          : "text-slate-700 hover:bg-white"
                      }`}
                    >
                      <span className="truncate">
                        {dev.full_name}{" "}
                        <span className="text-slate-400">({dev.email})</span>
                      </span>
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          checked
                            ? "border-indigo-600 bg-indigo-600 text-white"
                            : "border-slate-300 bg-white"
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}

export function ManageMembersModal({ open, onClose, project, onSuccess }) {
  const toast = useToast();
  const [developers, setDevelopers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState("");

  useEffect(() => {
    if (!open || !project) return;
    setApiError("");
    setSearch("");
    setSelectedIds(
      Array.isArray(project.developers)
        ? project.developers.map((d) => d.id)
        : []
    );

    let active = true;
    async function loadDevs() {
      setLoading(true);
      try {
        const res = await usersApi.list({
          role: "developer",
          is_active: true,
          limit: 100,
        });
        if (active) setDevelopers(res?.items || []);
      } catch (err) {
        if (active) setApiError(err.message || "Failed to load developers.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDevs();
    return () => {
      active = false;
    };
  }, [open, project]);

  const filtered = developers.filter((d) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      d.full_name?.toLowerCase().includes(q) ||
      d.email?.toLowerCase().includes(q)
    );
  });

  const toggle = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSave = async () => {
    if (!project?.id) return;
    setApiError("");
    setSubmitting(true);
    try {
      const updated = await projectsApi.updateMembers(project.id, selectedIds);
      toast.success("Project team members updated.");
      onSuccess?.(updated);
      onClose?.();
    } catch (err) {
      setApiError(err.message || "Failed to update team members.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? undefined : onClose}
      title="Manage Project Developers"
      description={project ? `Project: ${project.name}` : ""}
      maxWidth="max-w-md"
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
            type="button"
            disabled={submitting || loading}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save Members ({selectedIds.length})
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {apiError && <ErrorAlert title="Error" message={apiError} />}

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search developers by name or email..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-600"
          />
        </div>

        <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
          {loading ? (
            <div className="flex items-center justify-center py-8 text-xs text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
              Loading developers...
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No matching active developers found.
            </p>
          ) : (
            filtered.map((dev) => {
              const checked = selectedIds.includes(dev.id);
              return (
                <button
                  key={dev.id}
                  type="button"
                  onClick={() => toggle(dev.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left transition ${
                    checked
                      ? "bg-indigo-50 text-indigo-900"
                      : "hover:bg-slate-50"
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      {dev.full_name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {dev.email}
                    </p>
                  </div>
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-300 bg-white"
                    }`}
                  >
                    {checked && <Check className="h-3 w-3" />}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}
