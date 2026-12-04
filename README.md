# Project & Team Management Platform

> **Developer:** **Saranya N**  
> **Stack:** Next.js (App Router, JavaScript) · React · Tailwind CSS · Python · FastAPI · SQLAlchemy 2.0 · Alembic · PostgreSQL · JWT

A corporate-grade, full-stack **Project & Team Management Platform** enabling Administrators, Project Managers, and Developers to collaborate on projects, manage task lifecycles, track progress through real-time analytics dashboards, and maintain an immutable task audit trail.

---

## Table of Contents

1. [Project Overview & Role Capabilities](#1-project-overview--role-capabilities)
2. [System Architecture & Technology Stack](#2-system-architecture--technology-stack)
3. [Repository Structure](#3-repository-structure)
4. [Database Schema & Indexing Decisions](#4-database-schema--indexing-decisions)
5. [Security, RBAC, IDOR Prevention & Task Workflow](#5-security-rbac-idor-prevention--task-workflow)
6. [REST API Endpoint Reference (`/api/v1`)](#6-rest-api-endpoint-reference-apiv1)
7. [Frontend Pages & UI Architecture](#7-frontend-pages--ui-architecture)
8. [Prerequisites & Environment Setup](#8-prerequisites--environment-setup)
9. [Running & Stopping the Application (`start.sh` / `stop.sh`)](#9-running--stopping-the-application-startsh--stopsh)
10. [Default Seed Credentials](#10-default-seed-credentials)
11. [Automated Backend Testing](#11-automated-backend-testing)
12. [Troubleshooting](#12-troubleshooting)

---

## 1. Project Overview & Role Capabilities

The platform enforces role-based access control (RBAC) and object-level authorization (IDOR protection) on the backend across three distinct workspace roles:

- **Admin (`admin`)**
  - Provision, edit, activate/deactivate, and permanently delete unreferenced user accounts (`/users`).
  - Create, update, and delete projects; assign Project Managers and manage developer team members.
  - View all projects, tasks, comments, and activity logs across the organization.
  - Monitor organization-wide delivery KPIs, project completion progress, and team workload (`/dashboard/admin`).
- **Project Manager (`project_manager`)**
  - View projects assigned to them (`manager_id == current_user.id`) and manage developer memberships on those projects.
  - Create, update, assign, prioritize, and delete tasks within their assigned projects.
  - Review tasks submitted as `In Review` and approve them (`Completed`) or request changes (`In Progress`).
  - Collaborate via task comments and monitor project/developer analytics (`/dashboard/manager`).
- **Developer (`developer`)**
  - View projects they belong to and tasks specifically assigned to them (`assigned_to == current_user.id`).
  - Update task progress (`Pending` → `In Progress`) and submit completed work for review (`In Progress` → `In Review`).
  - Post comments/progress updates on assigned tasks and inspect activity history.
  - Track personal task KPIs, overdue items, and upcoming deadlines (`/dashboard/developer`).

---

## 2. System Architecture & Technology Stack

```mermaid
flowchart LR
    Browser["Next.js 14 Frontend\nReact + Tailwind CSS + Recharts\nPort 3000"] -->|"REST JSON + JWT Bearer"| API["FastAPI Backend\nPython + Uvicorn\nPort 8000"]
    API -->|"PyJWT + Bcrypt + IDOR Guards"| Security["Auth & RBAC Layer"]
    API -->|"SQLAlchemy 2.0 + Alembic"| DB[("PostgreSQL 14+\nPort 5432")]
    API -->|"OpenAPI 3.1"| Docs["Swagger UI (/docs)\nReDoc (/redoc)"]
```

| Layer | Technology & Pinned/Target Version | Purpose |
|---|---|---|
| **Frontend** | Next.js `14.2.15` (App Router, JavaScript), React `18.3.1` | Responsive multi-role web application with protected client routes |
| **Styling & Charts** | Tailwind CSS `3.4.14`, Lucide React `0.453.0`, Recharts `2.12.7` | Corporate slate/indigo UI, accessible modals/badges, interactive SVG charts |
| **Backend API** | Python `3.11+`, FastAPI `0.115.5`, Uvicorn `0.29.0`, Pydantic `2.10.2` | Typed REST endpoints, request/response validation, centralized error handling |
| **ORM & Migrations** | SQLAlchemy `2.0.36`, Alembic `1.14.0`, `psycopg[binary]==3.2.3` | Relational modeling, eager loading, PostgreSQL schema migrations |
| **Security** | PyJWT `2.9.0` (HS256), `bcrypt==4.2.1` | Stateless Bearer JWT authentication and secure password hashing |
| **Testing** | `pytest==8.3.4`, `httpx==0.28.1` | Automated integration test suite for auth, RBAC, IDOR, CRUD, and analytics |

### Service Ports & Documentation URLs

| Service / Endpoint | Default Port | URL |
|---|---|---|
| **Frontend Application** | `3000` | `http://localhost:3000` |
| **Backend REST API** | `8000` | `http://localhost:8000/api/v1` |
| **Health Check** | `8000` | `http://localhost:8000/api/v1/health` |
| **Swagger UI (OpenAPI)** | `8000` | `http://localhost:8000/docs` |
| **ReDoc Documentation** | `8000` | `http://localhost:8000/redoc` |
| **PostgreSQL Database** | `5432` | `localhost:5432` |

---

## 3. Repository Structure

```text
ProjectManagementPlatform/
├── backend/
│   ├── alembic/
│   │   ├── env.py
│   │   ├── script.py.mako
│   │   └── versions/
│   │       └── 0001_initial_schema.py    # Initial tables, FK/CHECK constraints & indexes
│   ├── app/
│   │   ├── core/
│   │   │   ├── config.py                 # Pydantic Settings (.env loading)
│   │   │   ├── database.py               # SQLAlchemy engine, SessionLocal, Base, get_db
│   │   │   ├── exceptions.py             # AppException & uniform JSON error handlers
│   │   │   ├── permissions.py            # JWT auth, role guards & object-level IDOR checks
│   │   │   └── security.py               # Bcrypt password hashing & PyJWT encode/decode
│   │   ├── models/                       # SQLAlchemy 2.0 ORM models & enums
│   │   │   ├── activity_log.py
│   │   │   ├── comment.py
│   │   │   ├── enums.py
│   │   │   ├── project.py                # Project & ProjectMember
│   │   │   ├── task.py
│   │   │   └── user.py
│   │   ├── routers/                      # Versioned FastAPI routers (/api/v1)
│   │   │   ├── auth.py
│   │   │   ├── comments.py
│   │   │   ├── dashboard.py
│   │   │   ├── health.py
│   │   │   ├── projects.py
│   │   │   ├── query_utils.py
│   │   │   ├── tasks.py
│   │   │   └── users.py
│   │   ├── schemas/                      # Pydantic v2 request/response DTOs
│   │   │   ├── auth.py
│   │   │   ├── comment.py
│   │   │   ├── common.py
│   │   │   ├── dashboard.py
│   │   │   ├── project.py
│   │   │   ├── task.py
│   │   │   └── user.py
│   │   ├── services/                     # Business logic, state machine, SQL analytics
│   │   │   ├── auth_service.py
│   │   │   ├── comment_service.py
│   │   │   ├── dashboard_service.py
│   │   │   ├── pagination.py
│   │   │   ├── project_service.py
│   │   │   ├── task_service.py
│   │   │   └── user_service.py
│   │   ├── main.py                       # FastAPI app factory, CORS, Swagger, routers
│   │   └── seed.py                       # Idempotent Admin + optional --demo data seed
│   ├── tests/                            # Pytest suite (14 automated test cases)
│   │   ├── conftest.py
│   │   ├── test_auth.py
│   │   ├── test_dashboard.py
│   │   ├── test_projects_tasks.py
│   │   ├── test_rbac_idor.py
│   │   └── test_validation_activity.py
│   ├── .env.example
│   ├── alembic.ini
│   └── requirements.txt                  # Exact pinned Python dependencies
├── frontend/
│   ├── src/
│   │   ├── app/                          # Next.js App Router pages (JavaScript)
│   │   │   ├── globals.css
│   │   │   ├── layout.js
│   │   │   ├── page.js
│   │   │   ├── login/page.js
│   │   │   ├── register/page.js
│   │   │   ├── dashboard/
│   │   │   │   ├── page.js
│   │   │   │   ├── admin/page.js
│   │   │   │   ├── manager/page.js
│   │   │   │   └── developer/page.js
│   │   │   ├── users/page.js
│   │   │   ├── projects/
│   │   │   │   ├── page.js
│   │   │   │   └── [id]/page.js
│   │   │   ├── tasks/
│   │   │   │   ├── page.js
│   │   │   │   └── [id]/page.js
│   │   │   └── profile/page.js
│   │   ├── components/                   # Reusable corporate UI components
│   │   │   ├── AppShell.js
│   │   │   ├── Badges.js
│   │   │   ├── DashboardCharts.js
│   │   │   ├── Modal.js
│   │   │   ├── Pagination.js
│   │   │   ├── ProjectFormModal.js
│   │   │   ├── ProtectedRoute.js
│   │   │   ├── StatCard.js
│   │   │   ├── States.js
│   │   │   └── TaskFormModal.js
│   │   ├── context/
│   │   │   ├── AuthContext.js
│   │   │   └── ToastContext.js
│   │   └── lib/
│   │       ├── api.js
│   │       └── constants.js
│   ├── .env.example
│   ├── .eslintrc.json
│   ├── jsconfig.json
│   ├── next.config.mjs
│   ├── package.json
│   ├── package-lock.json
│   ├── postcss.config.js
│   └── tailwind.config.js
├── .env.example
├── .gitattributes                        # Enforces LF line endings for *.sh
├── start.sh                              # Single-command startup script
├── stop.sh                               # Graceful process-tree shutdown script
└── README.md
```

---

## 4. Database Schema & Indexing Decisions

### 4.1 Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ PROJECTS : "manages (manager_id)"
    USERS ||--o{ PROJECT_MEMBERS : "member"
    PROJECTS ||--o{ PROJECT_MEMBERS : "has_members"
    PROJECTS ||--o{ TASKS : "contains"
    USERS ||--o{ TASKS : "assigned_to"
    USERS ||--o{ TASKS : "created_by"
    TASKS ||--o{ COMMENTS : "has"
    USERS ||--o{ COMMENTS : "authors"
    TASKS ||--o{ ACTIVITY_LOGS : "tracks"
    USERS ||--o{ ACTIVITY_LOGS : "performed_by"

    USERS {
        uuid id PK
        varchar full_name
        varchar email UK
        varchar password_hash
        varchar role "CHECK: admin | project_manager | developer"
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    PROJECTS {
        uuid id PK
        varchar name
        text description
        varchar status "CHECK: planned | active | on_hold | completed"
        uuid manager_id FK
        date start_date
        date end_date "CHECK: end_date >= start_date"
        timestamptz created_at
        timestamptz updated_at
    }

    PROJECT_MEMBERS {
        uuid project_id PK,FK
        uuid user_id PK,FK
        timestamptz assigned_at
    }

    TASKS {
        uuid id PK
        varchar title
        text description
        uuid project_id FK
        uuid assigned_to FK
        uuid created_by FK
        varchar priority "CHECK: Low | Medium | High | Critical"
        varchar status "CHECK: Pending | In Progress | In Review | Completed"
        date start_date
        date due_date "CHECK: due_date >= start_date"
        timestamptz created_at
        timestamptz updated_at
    }

    COMMENTS {
        uuid id PK
        uuid task_id FK
        uuid user_id FK
        text content
        timestamptz created_at
        timestamptz updated_at
    }

    ACTIVITY_LOGS {
        uuid id PK
        uuid task_id FK
        uuid user_id FK
        varchar action_type
        varchar field_name
        text old_value
        text new_value
        timestamptz created_at
    }
```

### 4.2 Tables & Referential Integrity Rules

Defined in [0001_initial_schema.py](file:///d:/Saranya/ProjectManagementPlatform/backend/alembic/versions/0001_initial_schema.py):

- **`users`**: Stores credentials and role metadata. `email` is unique and normalized lowercase. `role` is enforced via `CHECK (role IN ('admin', 'project_manager', 'developer'))`.
- **`projects`**: References `users.id` via `manager_id` (`ON DELETE RESTRICT`) so a Project Manager cannot be permanently orphaned from managed projects. Enforces `CHECK (end_date >= start_date)` and `status` values.
- **`project_members`**: Association table with composite primary key `(project_id, user_id)` and `ON DELETE CASCADE` on both FKs to prevent duplicate developer assignments and cleanly cascade membership removal.
- **`tasks`**: References `projects.id` (`ON DELETE CASCADE`) and `users.id` for both `assigned_to` and `created_by` (`ON DELETE RESTRICT`). Enforces `priority`, `status`, and `CHECK (due_date >= start_date)`.
- **`comments`**: References `tasks.id` (`ON DELETE CASCADE`) and `users.id` (`ON DELETE RESTRICT`).
- **`activity_logs`**: Immutable audit records referencing `tasks.id` (`ON DELETE CASCADE`) and `users.id` (`ON DELETE RESTRICT`).

### 4.3 Indexing Decisions & Query Optimization

Every index is designed around the platform's exact query filters, RBAC scopes, sort orders, and analytics aggregations:

| Table | Index / Constraint | Columns | Justification |
|---|---|---|---|
| `users` | `uq_users_email` | `(email)` | Unique B-tree index enabling $O(\log N)$ authentication lookups and preventing duplicate registrations. |
| `users` | `ix_users_role_is_active` | `(role, is_active)` | Speeds up Admin user filtering and Project Manager dropdown queries (`WHERE role = 'developer' AND is_active = true`). |
| `projects` | `ix_projects_manager_status` | `(manager_id, status)` | Composite index matching Project Manager scoping (`WHERE manager_id = :uid`) combined with status filtering. |
| `project_members` | `ix_project_members_user_project` | `(user_id, project_id)` | Reverse composite index complementing the `(project_id, user_id)` PK so Developer scoping ("projects I belong to") performs an index scan instead of a sequential scan. |
| `tasks` | `ix_tasks_assigned_status_due` | `(assigned_to, status, due_date)` | Composite index matching Developer task lists, status filtering, `ORDER BY due_date`, and overdue counts (`status != 'Completed' AND due_date < CURRENT_DATE`). |
| `tasks` | `ix_tasks_project_status_priority` | `(project_id, status, priority)` | Powers Project Detail task filtering and per-project status/priority analytics aggregations. |
| `tasks` | `ix_tasks_due_date` | `(due_date)` | Supports organization-wide Admin sorting by `due_date` and global overdue task scans. |
| `comments` | `ix_comments_task_created` | `(task_id, created_at)` | Serves paginated task comment threads in chronological order directly from the index. |
| `activity_logs` | `ix_activity_logs_task_created` | `(task_id, created_at)` | Serves chronological task activity timelines without an in-memory sort step. |

### 4.4 Avoiding Unnecessary Queries (N+1 Prevention)
- **Eager Loading**: Project and Task queries use SQLAlchemy `joinedload` and `selectinload` (e.g., loading `project.manager`, `project.member_links -> user`, `task.project`, `task.assignee`, `task.creator`, `comment.author`, `activity.user`) to avoid N+1 round-trips during serialization.
- **Database-Side Aggregations**: All dashboard statistics (`status_counts`, `priority_breakdown`, `overdue_tasks`, `completion_percentage`, `project_progress`, `team_workload`) are computed directly in PostgreSQL using SQL `COUNT`, `CASE`, and `GROUP BY` expressions in [dashboard_service.py](file:///d:/Saranya/ProjectManagementPlatform/backend/app/services/dashboard_service.py) — never hardcoded or aggregated from full Python row loads.

---

## 5. Security, RBAC, IDOR Prevention & Task Workflow

### 5.1 Authentication & Privilege Escalation Protection
- Passwords are hashed using `bcrypt` with per-password random salts in [security.py](file:///d:/Saranya/ProjectManagementPlatform/backend/app/core/security.py).
- JWT access tokens (`HS256`) carry `sub` (user UUID), `role`, `iat`, and `exp`.
- **Public registration (`POST /api/v1/auth/register`)** always assigns `role = "developer"`, ignoring any role field supplied by an untrusted client. Only an authenticated Admin can create `project_manager` or `admin` accounts via `POST /api/v1/users`.
- Inactive accounts (`is_active = false`) are rejected at both login and JWT dependency resolution (`401`).

### 5.2 Role & Object-Level Authorization (IDOR Matrix)

Implemented in [permissions.py](file:///d:/Saranya/ProjectManagementPlatform/backend/app/core/permissions.py) and enforced in every service method:

| Capability | Admin | Project Manager | Developer |
|---|---|---|---|
| **List / Create / Edit / Delete Users** | Full access (cannot self-deactivate or self-delete) | Read-only `GET /users?role=developer` for assignee selection | `403 Forbidden` |
| **Create / Delete Projects** | Full access | `403 Forbidden` | `403 Forbidden` |
| **View Project & Project Tasks** | All projects | Only where `project.manager_id == user.id` | Only where `user.id` is in `project_members` |
| **Update Project / Assign Developers** | Full access | Allowed on own assigned projects (`manager_id` immutable to PM) | `403 Forbidden` |
| **Create / Edit / Delete Tasks** | All projects | Only within projects where `project.manager_id == user.id` | `403 Forbidden` |
| **View Task / Comments / Activity** | All tasks | Only tasks inside their managed projects | **Only tasks where `task.assigned_to == user.id`** (`403` on other devs' tasks) |
| **Update Task Status** | Any valid transition | Any valid transition on managed projects (including `In Review` → `Completed`) | Only on own tasks: `Pending` → `In Progress` → `In Review` (cannot self-approve to `Completed`) |
| **Post Comment** | Any task | Tasks in managed projects | Only tasks assigned to them |
| **Dashboard Analytics** | Organization-wide | Scoped to managed projects | Scoped to member projects & assigned tasks |

### 5.3 Task Status State Machine

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> InProgress : "Developer / PM / Admin"
    InProgress --> InReview : "Developer submits for review (or PM/Admin)"
    InReview --> Completed : "PM / Admin approves"
    InReview --> InProgress : "PM / Admin requests changes"
    Completed --> InProgress : "PM / Admin reopens"
```

Every task creation, field edit, assignee change, status transition, and comment automatically inserts an `ActivityLog` entry inside the **same database transaction** in [task_service.py](file:///d:/Saranya/ProjectManagementPlatform/backend/app/services/task_service.py) and [comment_service.py](file:///d:/Saranya/ProjectManagementPlatform/backend/app/services/comment_service.py).

### 5.4 Centralized Error Envelope

All `AppException`, `HTTPException`, `RequestValidationError`, SQLAlchemy `IntegrityError`, and unexpected errors are normalized in [exceptions.py](file:///d:/Saranya/ProjectManagementPlatform/backend/app/core/exceptions.py):

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "You do not have permission to access this task.",
    "details": null
  }
}
```

---

## 6. REST API Endpoint Reference (`/api/v1`)

Interactive API documentation is generated automatically by FastAPI:
- **Swagger UI:** `http://localhost:8000/docs`
- **ReDoc:** `http://localhost:8000/redoc`

All listing endpoints return paginated responses in the format:
`{ "items": [...], "total": int, "page": int, "limit": int, "total_pages": int }`.

### 6.1 Health & Authentication (`/api/v1/auth`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/v1/health` | Public | Verifies API and PostgreSQL connectivity (`SELECT 1`). |
| `POST` | `/api/v1/auth/register` | Public | Registers a new `developer` account and returns `{ access_token, token_type, user }`. |
| `POST` | `/api/v1/auth/login` | Public | Authenticates email/password and returns `{ access_token, token_type, user }`. |
| `GET` | `/api/v1/auth/me` | Authenticated | Returns the current user's profile. |
| `PATCH` | `/api/v1/auth/me` | Authenticated | Updates own `full_name` and/or password (requires `current_password`). |

### 6.2 User Management (`/api/v1/users`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/v1/users` | Admin (PM for `?role=developer`) | Paginated user list with `search`, `role`, and `is_active` filters. |
| `POST` | `/api/v1/users` | Admin | Creates a user with any role (`admin`, `project_manager`, `developer`). |
| `GET` | `/api/v1/users/{user_id}` | Admin or self | Retrieves user details. |
| `PATCH` | `/api/v1/users/{user_id}` | Admin | Updates `full_name`, `role`, or `is_active` (blocks self-deactivation/self-demotion). |
| `DELETE` | `/api/v1/users/{user_id}` | Admin | Soft-deactivates user by default; pass `?permanent=true` to permanently delete an unreferenced user (returns `409 USER_IN_USE` if linked to projects, tasks, comments, or activity logs). |

### 6.3 Project Management (`/api/v1/projects`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/v1/projects` | Authenticated (Scoped) | Paginated projects with `search`, `status`, and `manager_id` filters. |
| `POST` | `/api/v1/projects` | Admin | Creates a project, validates `manager_id` (`project_manager`) and `developer_ids` (`developer`). |
| `GET` | `/api/v1/projects/{project_id}` | Admin / Assigned PM / Member Dev | Returns project details, assigned PM, developers list, and task count. |
| `PATCH` | `/api/v1/projects/{project_id}` | Admin / Assigned PM | Updates project metadata and dates. |
| `PUT` | `/api/v1/projects/{project_id}/members` | Admin / Assigned PM | Replaces assigned developers (`{ "developer_ids": [...] }`). |
| `DELETE` | `/api/v1/projects/{project_id}` | Admin | Deletes a project and cascades tasks, memberships, comments, and logs. |

### 6.4 Task Management (`/api/v1/tasks`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/v1/tasks` | Authenticated (Scoped) | Paginated tasks with `search`, `status`, `priority`, `project_id`, `assigned_to`, `overdue` (`true`/`false`), `sort_by` (`due_date`, `created_at`, `priority`, `status`, `title`), and `sort_order` (`asc`/`desc`). |
| `POST` | `/api/v1/tasks` | Admin / Project PM | Creates task (`Pending`), verifies assignee is an active member developer, logs `TASK_CREATED`. |
| `GET` | `/api/v1/tasks/{task_id}` | Admin / Project PM / Assigned Dev | Returns task details with computed `is_overdue` flag (`403` for unauthorized users). |
| `PATCH` | `/api/v1/tasks/{task_id}` | Admin / Project PM | Updates task fields/assignee/dates/priority/status and writes `ActivityLog` entries. |
| `PATCH` | `/api/v1/tasks/{task_id}/status` | Admin / Project PM / Assigned Dev | Enforces role-based state transitions and logs `STATUS_CHANGED`. |
| `DELETE` | `/api/v1/tasks/{task_id}` | Admin / Project PM | Deletes task and cascades comments/logs. |

### 6.5 Comments & Activity History (`/api/v1/tasks/{task_id}/...`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/v1/tasks/{task_id}/comments` | Admin / Project PM / Assigned Dev | Paginated comments ordered chronologically with author details. |
| `POST` | `/api/v1/tasks/{task_id}/comments` | Admin / Project PM / Assigned Dev | Adds a comment and logs `COMMENT_ADDED` in `activity_logs`. |
| `GET` | `/api/v1/tasks/{task_id}/activities` | Admin / Project PM / Assigned Dev | Paginated audit trail with actor (`full_name`, `role`), `action_type`, `field_name`, `old_value`, `new_value`, and `created_at`. |

### 6.6 Dashboard Analytics (`/api/v1/dashboard`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/v1/dashboard/summary` | Authenticated | Unified role-scoped analytics payload. |
| `GET` | `/api/v1/dashboard/admin` | Admin | Organization-wide KPIs, status/priority distributions, project progress, and team workload. |
| `GET` | `/api/v1/dashboard/manager` | Project Manager | Managed-project KPIs, status/priority/workload charts, and awaiting-review tasks. |
| `GET` | `/api/v1/dashboard/developer` | Developer | Personal task KPIs, status/priority charts, and upcoming/overdue deadlines. |

---

## 7. Frontend Pages & UI Architecture

Built in JavaScript with Next.js App Router (`frontend/src/app/`) and Tailwind CSS:

| Route | Role Access | Capabilities |
|---|---|---|
| `/login` | Public | Email/password login form with inline validation, error alert, and redirect to role dashboard. |
| `/register` | Public | Self-registration form creating a Developer account with password confirmation. |
| `/dashboard` | Authenticated | Automatically dispatches to `/dashboard/admin`, `/dashboard/manager`, or `/dashboard/developer`. |
| `/dashboard/admin` | Admin | Global KPI cards, Task Status Donut Chart, Priority Breakdown Bar Chart, Team Workload Bar Chart, Project Progress list, and Recent Activity feed. |
| `/dashboard/manager` | Project Manager | Managed-project KPIs, "Tasks Awaiting Review" (`In Review`) quick-approve/request-changes panel, Status/Priority/Workload charts, and project progress. |
| `/dashboard/developer` | Developer | Personal task KPIs, Status & Priority charts, and upcoming/overdue tasks with quick "Start Work" / "Submit for Review" actions. |
| `/users` | Admin | Searchable/filterable paginated user table, **Create User** modal, **Edit** modal (name, role, active status), **Activate/Deactivate** toggle, and permanent **Delete** with confirmation dialog. |
| `/projects` | Authenticated (Scoped) | Searchable/filterable paginated project list; Admin create/edit/delete modals; Admin/PM developer assignment modal. |
| `/projects/[id]` | Scoped | Project header, dates, assigned PM, assigned developers list, and scoped project tasks table with quick task creation. |
| `/tasks` | Authenticated (Scoped) | Search by title; filter by status, priority, project, and overdue toggle; sort by `due_date`; pagination; overdue badges; create/edit/delete modals (Admin/PM). |
| `/tasks/[id]` | Scoped | Full task metadata, role-aware status workflow buttons, threaded Comments section, and chronological Activity History timeline. |
| `/profile` | Authenticated | Account summary, personal workspace stats snapshot, Full Name update, and password change form. |

---

## 8. Prerequisites & Environment Setup

### Prerequisites
- **Python** `3.11+`
- **Node.js** `18+` & **npm** `10+`
- **PostgreSQL** `14+` running locally
- **Bash** (Linux/macOS, WSL, or Git Bash on Windows) for `./start.sh` and `./stop.sh`

### Step 1 — Create PostgreSQL Databases
Connect to PostgreSQL (`psql -U postgres` or pgAdmin) and create the application and test databases:

```sql
CREATE DATABASE project_management;
CREATE DATABASE project_management_test;
```

### Step 2 — Configure Environment Variables
Copy the example files and update `DATABASE_URL`, `TEST_DATABASE_URL`, `JWT_SECRET_KEY`, and `SEED_ADMIN_*`:

```bash
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Key environment variables:
- `DATABASE_URL`: `postgresql+psycopg://postgres:postgres@localhost:5432/project_management`
- `TEST_DATABASE_URL`: `postgresql+psycopg://postgres:postgres@localhost:5432/project_management_test`
- `JWT_SECRET_KEY`: Strong random secret string for signing JWTs
- `CORS_ORIGINS`: `http://localhost:3000`
- `NEXT_PUBLIC_API_URL`: `http://localhost:8000/api/v1`

### Step 3 — Install Dependencies

**Backend:**
```bash
cd backend
python -m venv .venv
# Linux / macOS:
source .venv/bin/activate
# Windows PowerShell:
# .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
cd ..
```

**Frontend:**
```bash
cd frontend
npm install
cd ..
```

---

## 9. Running & Stopping the Application (`start.sh` / `stop.sh`)

### One-Command Startup (Bash / Git Bash / WSL)

```bash
chmod +x start.sh stop.sh
./start.sh
```

To also seed sample Project Manager, Developer, Project, Tasks, and Comments demo data:

```bash
./start.sh --demo
```

To start Next.js in production build mode instead of dev mode:

```bash
FRONTEND_MODE=prod ./start.sh --demo
```

**What `start.sh` does:**
1. Validates `.env` / `backend/.env` configuration (`DATABASE_URL`, `JWT_SECRET_KEY`), Python dependencies, and `frontend/node_modules`.
2. Checks `.pids/` so duplicate instances are not launched accidentally.
3. Runs `alembic upgrade head` against PostgreSQL.
4. Runs `python -m app.seed` (or `--demo`) idempotently.
5. Starts FastAPI (`uvicorn app.main:app --port 8000`) and Next.js (`npm run dev -- --port 3000`) in the background, storing PIDs in `.pids/` and logs in `logs/backend.log` and `logs/frontend.log`.
6. Polls `http://127.0.0.1:8000/api/v1/health` and `http://127.0.0.1:3000` before reporting readiness.

### Graceful Shutdown

```bash
./stop.sh
```

**What `stop.sh` does:**
- Reads `.pids/backend.pid` and `.pids/frontend.pid`.
- Gracefully terminates only the processes started by `start.sh` and their child process trees (without touching unrelated processes).
- Cleans up `.pids/*.pid`.

### Manual Startup (Windows PowerShell Alternative)

**Terminal 1 — Backend:**
```powershell
cd d:\Saranya\ProjectManagementPlatform\backend
.\.venv\Scripts\Activate.ps1
alembic upgrade head
python -m app.seed --demo
uvicorn app.main:app --reload --port 8000
```

**Terminal 2 — Frontend:**
```powershell
cd d:\Saranya\ProjectManagementPlatform\frontend
npm run dev
```

---

## 10. Default Seed Credentials

Running `python -m app.seed` creates the initial Admin account configured in `.env`:

| Role | Email | Default Password |
|---|---|---|
| **Admin** | `admin@appzeon.com` | `Admin@12345` |

When seeded with `--demo`, the following sample users are also created:

| Role | Name | Email | Default Password |
|---|---|---|---|
| **Project Manager** | Priya Nair | `pm@appzeon.com` | `Password@123` |
| **Developer** | Arjun Mehta | `dev1@appzeon.com` | `Password@123` |
| **Developer** | Sneha Kulkarni | `dev2@appzeon.com` | `Password@123` |

---

## 11. Automated Backend Testing

The automated test suite in `backend/tests/` contains **14 test cases** across 5 modules:

| Test File | Coverage |
|---|---|
| `test_auth.py` | Health check, developer registration, duplicate email (`409`), registration privilege-escalation prevention, inactive user login rejection (`401`), JWT auth & profile update, Admin user management, self-delete protection (`400`), and permanent user deletion (`?permanent=true`). |
| `test_rbac_idor.py` | Role-based restriction checks, strict IDOR isolation between unrelated Developers and Project Managers (`403`), and task status transition rules (`Developer` up to `In Review`; `PM`/`Admin` approves `Completed`). |
| `test_projects_tasks.py` | Project CRUD, developer member assignment, task assignment validation (assignee must be active project developer), search by title, filter by status/priority/overdue, sort by `due_date`, and pagination metadata. |
| `test_validation_activity.py` | Structured `422` error envelope on invalid enums/emails/date ranges, plus automatic `ActivityLog` creation on task creation, assignee changes, status updates, and comments. |
| `test_dashboard.py` | Real database-computed dashboard metrics (`total_projects`, `total_tasks`, `overdue_tasks`, `completion_percentage`, `status_counts`, `priority_breakdown`) across Admin, PM, and Developer scopes. |

Run tests from `backend/`:

```bash
cd backend
pytest -v
```

By default, [conftest.py](file:///d:/Saranya/ProjectManagementPlatform/backend/tests/conftest.py) uses `TEST_DATABASE_URL` when set (e.g., PostgreSQL `project_management_test`) and falls back to an isolated SQLite in-memory database with `PRAGMA foreign_keys=ON` if `TEST_DATABASE_URL` is unset.

---

## 12. Troubleshooting

- **`FATAL: password authentication failed for user "postgres"`**: Ensure `DATABASE_URL` and `TEST_DATABASE_URL` in both `.env` and `backend/.env` match your local PostgreSQL `postgres` password (URL-encode special characters such as `@` as `%40`).
- **Database does not exist**: Create `project_management` and `project_management_test` in PostgreSQL before running `alembic upgrade head` or `./start.sh`.
- **Frontend cannot reach API / CORS error**: Verify `NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1` in `frontend/.env.local` and `CORS_ORIGINS=http://localhost:3000` in `backend/.env`, and confirm FastAPI is running on port `8000`.
- **Line endings on Windows when running `./start.sh`**: `.gitattributes` enforces `LF` line endings for `*.sh`. If edited manually in a Windows editor, convert line endings to `LF` before running in WSL/Linux.

---

## Developer

**Developed by:** **Saranya N**
