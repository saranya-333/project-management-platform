"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  User as UserIcon,
  Users,
  X,
  Layers,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  ROLES,
  getDashboardPathForRole,
  getInitials,
} from "@/lib/constants";
import { RoleBadge } from "@/components/Badges";

export function AppShell({ title, subtitle, breadcrumbs = [], actions, children }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const dashboardHref = getDashboardPathForRole(user?.role);

  const navItems = [
    {
      label: "Dashboard",
      href: dashboardHref,
      matchPrefix: "/dashboard",
      icon: LayoutDashboard,
      roles: [ROLES.ADMIN, ROLES.PROJECT_MANAGER, ROLES.DEVELOPER],
    },
    {
      label: "Projects",
      href: "/projects",
      matchPrefix: "/projects",
      icon: FolderKanban,
      roles: [ROLES.ADMIN, ROLES.PROJECT_MANAGER, ROLES.DEVELOPER],
    },
    {
      label: "Tasks",
      href: "/tasks",
      matchPrefix: "/tasks",
      icon: CheckSquare,
      roles: [ROLES.ADMIN, ROLES.PROJECT_MANAGER, ROLES.DEVELOPER],
    },
    {
      label: "Users",
      href: "/users",
      matchPrefix: "/users",
      icon: Users,
      roles: [ROLES.ADMIN],
    },
    {
      label: "Profile",
      href: "/profile",
      matchPrefix: "/profile",
      icon: UserIcon,
      roles: [ROLES.ADMIN, ROLES.PROJECT_MANAGER, ROLES.DEVELOPER],
    },
  ].filter((item) => !user?.role || item.roles.includes(user.role));

  const isNavActive = (item) => {
    if (pathname === item.href) return true;
    if (item.matchPrefix && pathname.startsWith(item.matchPrefix)) return true;
    return false;
  };

  const renderNavLinks = (isMobile = false) => (
    <nav className="flex-1 space-y-1 px-3 py-4">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = isNavActive(item);
        return (
          <Link
            key={item.label}
            href={item.href}
            title={!isMobile && collapsed ? item.label : undefined}
            className={`group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
              active
                ? "bg-indigo-50 text-indigo-700"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            } ${!isMobile && collapsed ? "justify-center px-2" : ""}`}
          >
            <Icon
              className={`h-4 w-4 shrink-0 transition ${
                active
                  ? "text-indigo-600"
                  : "text-slate-400 group-hover:text-slate-700"
              }`}
            />
            {(isMobile || !collapsed) && <span>{item.label}</span>}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-slate-200 bg-white transition-all duration-200 lg:flex ${
          collapsed ? "w-[72px]" : "w-60"
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-slate-200 px-4 ${
            collapsed ? "justify-center" : "justify-between"
          }`}
        >
          <Link
            href={dashboardHref}
            className="flex items-center gap-2.5 overflow-hidden"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-subtle">
              <Layers className="h-4 w-4" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
                  Appzeon PM
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  Workspace
                </p>
              </div>
            )}
          </Link>

          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Collapse sidebar"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {renderNavLinks(false)}

        <div className="border-t border-slate-200 p-3">
          {collapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="flex w-full items-center justify-center rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Expand sidebar"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-800">
                  {user?.full_name || "User"}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {user?.email || ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => logout(true)}
                title="Sign out"
                className="rounded-md p-1.5 text-slate-400 transition hover:bg-white hover:text-rose-600"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
              <Link
                href={dashboardHref}
                className="flex items-center gap-2.5"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                  <Layers className="h-4 w-4" />
                </div>
                <span className="text-sm font-semibold text-slate-900">
                  Appzeon PM
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(true)}
            <div className="border-t border-slate-200 p-3">
              <button
                type="button"
                onClick={() => logout(true)}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0">
              {breadcrumbs.length > 0 && (
                <nav
                  aria-label="Breadcrumb"
                  className="mb-0.5 flex items-center gap-1.5 text-xs text-slate-400"
                >
                  {breadcrumbs.map((crumb, idx) => (
                    <span key={idx} className="flex items-center gap-1.5">
                      {idx > 0 && <span>/</span>}
                      {crumb.href ? (
                        <Link
                          href={crumb.href}
                          className="truncate hover:text-slate-700"
                        >
                          {crumb.label}
                        </Link>
                      ) : (
                        <span className="truncate font-medium text-slate-600">
                          {crumb.label}
                        </span>
                      )}
                    </span>
                  ))}
                </nav>
              )}
              <h1 className="truncate text-base font-semibold text-slate-900 sm:text-lg">
                {title || "Workspace"}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <RoleBadge role={user?.role} className="hidden sm:inline-flex" />

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left transition hover:bg-slate-50"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">
                  {getInitials(user?.full_name)}
                </div>
                <span className="hidden max-w-[130px] truncate text-xs font-medium text-slate-700 md:inline">
                  {user?.full_name || "Account"}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                  <div className="border-b border-slate-100 px-4 py-3">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {user?.full_name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {user?.email}
                    </p>
                    <div className="mt-2">
                      <RoleBadge role={user?.role} />
                    </div>
                  </div>
                  <div className="p-1.5">
                    <Link
                      href="/profile"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <UserIcon className="h-3.5 w-3.5 text-slate-500" />
                      Profile & Security
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        logout(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl space-y-6">
            {(subtitle || actions) && (
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                {subtitle ? (
                  <p className="text-sm text-slate-500">{subtitle}</p>
                ) : (
                  <div />
                )}
                {actions && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    {actions}
                  </div>
                )}
              </div>
            )}

            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
