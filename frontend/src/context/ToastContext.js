"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from "lucide-react";

const ToastContext = createContext(null);

const TOAST_STYLES = {
  success: {
    container: "border-emerald-200 bg-white text-slate-900",
    icon: "text-emerald-600",
    Icon: CheckCircle2,
  },
  error: {
    container: "border-rose-200 bg-white text-slate-900",
    icon: "text-rose-600",
    Icon: AlertCircle,
  },
  warning: {
    container: "border-amber-200 bg-white text-slate-900",
    icon: "text-amber-600",
    Icon: AlertTriangle,
  },
  info: {
    container: "border-indigo-200 bg-white text-slate-900",
    icon: "text-indigo-600",
    Icon: Info,
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ title, message, type = "info", duration = 4000 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev, { id, title, message, type }]);
      if (duration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }
      return id;
    },
    [removeToast]
  );

  const toast = useMemo(
    () => ({
      success: (message, title = "Success") =>
        addToast({ type: "success", title, message }),
      error: (message, title = "Error") =>
        addToast({ type: "error", title, message, duration: 5500 }),
      warning: (message, title = "Warning") =>
        addToast({ type: "warning", title, message }),
      info: (message, title = "Notice") =>
        addToast({ type: "info", title, message }),
    }),
    [addToast]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 top-4 z-50 flex w-full max-w-sm flex-col gap-2.5"
      >
        {toasts.map((item) => {
          const style = TOAST_STYLES[item.type] || TOAST_STYLES.info;
          const IconComponent = style.Icon;
          return (
            <div
              key={item.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg transition-all ${style.container}`}
            >
              <IconComponent className={`mt-0.5 h-5 w-5 shrink-0 ${style.icon}`} />
              <div className="min-w-0 flex-1">
                {item.title && (
                  <p className="text-sm font-semibold text-slate-900">
                    {item.title}
                  </p>
                )}
                {item.message && (
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    {item.message}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => removeToast(item.id)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}
