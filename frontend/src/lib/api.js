const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"
).replace(/\/$/, "");

export const TOKEN_STORAGE_KEY = "pm_access_token";
export const USER_STORAGE_KEY = "pm_user";

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export function getStoredToken() {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredSession(token, user) {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
    if (user) {
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredSession() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getStoredUser() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  constructor(message, { status = 500, code = "API_ERROR", details = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function extractErrorMessage(payload, fallbackStatus) {
  if (!payload) {
    return {
      code: `HTTP_${fallbackStatus}`,
      message: `Request failed with status ${fallbackStatus}.`,
      details: null,
    };
  }

  // Standard project error envelope: { error: { code, message, details } }
  if (payload.error && typeof payload.error === "object") {
    return {
      code: payload.error.code || `HTTP_${fallbackStatus}`,
      message:
        payload.error.message || `Request failed with status ${fallbackStatus}.`,
      details: payload.error.details ?? null,
    };
  }

  // FastAPI default { detail: "..." | [...] }
  if (payload.detail !== undefined) {
    if (typeof payload.detail === "string") {
      return {
        code: `HTTP_${fallbackStatus}`,
        message: payload.detail,
        details: null,
      };
    }
    if (Array.isArray(payload.detail)) {
      const formatted = payload.detail
        .map((item) => {
          if (typeof item === "string") return item;
          const loc = Array.isArray(item.loc)
            ? item.loc.filter((p) => p !== "body").join(".")
            : "";
          return loc ? `${loc}: ${item.msg}` : item.msg || "Validation error";
        })
        .join("; ");
      return {
        code: "VALIDATION_ERROR",
        message: formatted || "Validation failed.",
        details: payload.detail,
      };
    }
  }

  if (typeof payload.message === "string") {
    return {
      code: payload.code || `HTTP_${fallbackStatus}`,
      message: payload.message,
      details: payload.details ?? null,
    };
  }

  return {
    code: `HTTP_${fallbackStatus}`,
    message: `Request failed with status ${fallbackStatus}.`,
    details: null,
  };
}

export function buildQueryString(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    searchParams.set(key, String(value));
  });
  const qs = searchParams.toString();
  return qs ? `?${qs}` : "";
}

async function request(path, options = {}) {
  const {
    method = "GET",
    body,
    params,
    headers = {},
    skipAuthRedirect = false,
  } = options;

  const url = `${API_BASE_URL}${path}${buildQueryString(params)}`;
  const token = getStoredToken();

  const requestHeaders = {
    Accept: "application/json",
    ...headers,
  };

  if (body !== undefined && !(body instanceof FormData)) {
    requestHeaders["Content-Type"] = "application/json";
  }

  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
          ? body
          : JSON.stringify(body),
    });
  } catch (networkErr) {
    throw new ApiError(
      "Unable to reach the server. Please verify the API service is running.",
      {
        status: 0,
        code: "NETWORK_ERROR",
        details: networkErr?.message || null,
      }
    );
  }

  let payload = null;
  const contentType = response.headers.get("content-type") || "";
  if (response.status !== 204 && contentType.includes("application/json")) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const parsed = extractErrorMessage(payload, response.status);

    if (response.status === 401 && !skipAuthRedirect) {
      clearStoredSession();
      if (typeof unauthorizedHandler === "function") {
        unauthorizedHandler();
      } else if (typeof window !== "undefined") {
        const currentPath = window.location.pathname;
        if (currentPath !== "/login" && currentPath !== "/register") {
          window.location.href = "/login";
        }
      }
    }

    throw new ApiError(parsed.message, {
      status: response.status,
      code: parsed.code,
      details: parsed.details,
    });
  }

  return payload;
}

export const authApi = {
  register: (data) =>
    request("/auth/register", {
      method: "POST",
      body: data,
      skipAuthRedirect: true,
    }),
  login: (data) =>
    request("/auth/login", {
      method: "POST",
      body: data,
      skipAuthRedirect: true,
    }),
  me: () => request("/auth/me"),
  updateMe: (data) =>
    request("/auth/me", {
      method: "PATCH",
      body: data,
    }),
};

export const usersApi = {
  list: (params = {}) => request("/users", { params }),
  get: (id) => request(`/users/${id}`),
  create: (data) => request("/users", { method: "POST", body: data }),
  update: (id, data) =>
    request(`/users/${id}`, { method: "PATCH", body: data }),
  remove: (id, permanent = false) =>
    request(`/users/${id}`, {
      method: "DELETE",
      params: permanent ? { permanent: true } : undefined,
    }),
};

export const projectsApi = {
  list: (params = {}) => request("/projects", { params }),
  get: (id) => request(`/projects/${id}`),
  create: (data) => request("/projects", { method: "POST", body: data }),
  update: (id, data) =>
    request(`/projects/${id}`, { method: "PATCH", body: data }),
  updateMembers: (id, developerIds) =>
    request(`/projects/${id}/members`, {
      method: "PUT",
      body: { developer_ids: developerIds },
    }),
  remove: (id) => request(`/projects/${id}`, { method: "DELETE" }),
};

export const tasksApi = {
  list: (params = {}) => request("/tasks", { params }),
  get: (id) => request(`/tasks/${id}`),
  create: (data) => request("/tasks", { method: "POST", body: data }),
  update: (id, data) =>
    request(`/tasks/${id}`, { method: "PATCH", body: data }),
  updateStatus: (id, status) =>
    request(`/tasks/${id}/status`, {
      method: "PATCH",
      body: { status },
    }),
  remove: (id) => request(`/tasks/${id}`, { method: "DELETE" }),
  listComments: (taskId, params = {}) =>
    request(`/tasks/${taskId}/comments`, { params }),
  addComment: (taskId, content) =>
    request(`/tasks/${taskId}/comments`, {
      method: "POST",
      body: { content },
    }),
  listActivities: (taskId, params = {}) =>
    request(`/tasks/${taskId}/activities`, { params }),
};

export const dashboardApi = {
  summary: () => request("/dashboard/summary"),
  admin: () => request("/dashboard/admin"),
  manager: () => request("/dashboard/manager"),
  developer: () => request("/dashboard/developer"),
};
