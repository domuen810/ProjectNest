# ProjectNest

ProjectNest is a portfolio software engineering project based on a real-world retail fit-out workflow.

It is designed as an internal operations system for teams involved in the design, manufacturing, and delivery of retail stores and counters. The system aims to provide a single source of truth for project progress, site surveys, drawing revisions, and factory production information.

## Problem

Retail fit-out projects involve information moving across design, engineering, factory, and management teams.

In the original workflow, communication may happen through email, phone, messaging apps, and face-to-face discussions. Important project information and drawing revisions can therefore become fragmented across different channels and local files.

ProjectNest is intended to make critical operational information easier to track and answer three key questions:

- Where is the project now?
- Which information or drawing should be used now?
- What changed?

Existing communication channels are not replaced. ProjectNest acts as the central source for important project information and history.

## Current Scope

The MVP focuses on the workflow from project creation through factory production, including:

- Projects and stores
- Site survey work orders and survey visits
- Drawing stages and revision history
- Production orders
- Factory production stage progress
- Internal users and roles
- File metadata and document relationships

Later phases may extend into logistics, site installation, acceptance, and maintenance workflows.

## Architecture

ProjectNest uses a Modular Monolith architecture with explicit layer boundaries, following Clean Architecture principles where appropriate.

The backend currently contains four .NET projects:

- `ProjectNest.Api` — ASP.NET Core Web API and application entry point
- `ProjectNest.Application` — application use cases and orchestration
- `ProjectNest.Domain` — core business concepts and business rules
- `ProjectNest.Infrastructure` — persistence and external technical concerns

Current dependency direction:

```text
Api → Application
Api → Infrastructure
Infrastructure → Application
Application → Domain
Domain → nothing
```

The system is organised around business areas including Projects, Surveys, Drawings, Production, and Identity.

## Technology Stack

### Backend

- C#
- .NET 10
- ASP.NET Core Web API
- OpenAPI
- Entity Framework Core
- PostgreSQL

### Frontend

- React
- TypeScript
- Vite

### Engineering

- Git and GitHub
- Feature branch and Pull Request workflow
- Automated Domain and Identity testing
- GitHub Actions CI/CD — planned
- Cloud deployment — planned

## Repository Structure

```text
ProjectNest/
├── docs/
│   ├── architecture.md
│   ├── business-lifecycle.md
│   ├── domain-and-data-model.md
│   ├── requirements.md
│   ├── technical-overview.md
│   └── adr/
├── frontend/
│   ├── src/
│   ├── package.json
│   └── vite.config.ts
├── src/
│   ├── ProjectNest.Api/
│   ├── ProjectNest.Application/
│   ├── ProjectNest.Domain/
│   └── ProjectNest.Infrastructure/
├── README.md
└── ProjectNest.slnx
```

## Documentation

Detailed project documentation is maintained in the `docs` directory:

- [Business Lifecycle](docs/business-lifecycle.md) — real-world business workflow and project lifecycle
- [Requirements](docs/requirements.md) — system requirements and MVP scope
- [Architecture](docs/architecture.md) — architecture decisions and system boundaries
- [Domain and Data Model](docs/domain-and-data-model.md) — domain concepts, relationships, rules, and logical data model
- [Technical Overview](docs/technical-overview.md) — technical direction and implementation context

## Development Status

Implemented:

- ASP.NET Core Identity cookie authentication and role-based API authorization
- Fixed SystemRole and JobPosition catalogs, user administration API, and administrator UI
- Interactive one-time first-administrator CLI; it requires the Identity database schema to exist
- EF Core migrations and [development data setup](docs/development-seed.md)
- Live Brand, Mall, Store and Project registers, reference documents, saved contacts and annual Project numbering
- The Project register includes Designer names, filters and pagination.
- Site Survey work orders, visits, project-assignment authorization, Designer confirmation, and private file upload/download

Still in progress:

- Drawing and Production workflows
- End-to-end tests across the frontend, API, and PostgreSQL
- CI/CD and deployment

Survey file binaries use a private local file-system provider by default at
`src/ProjectNest.Api/App_Data/stored-files`. Set `FileStorage__RootPath` to
override this location. Files are served only through the authorized API;
the local storage directory is excluded from Git.

For local development testing only, an ADMIN can temporarily perform the
responsible Designer's survey confirmation, final report upload and work order
completion actions. This does not bypass required files or other business
validation, and the actual administrator remains recorded as the actor. Enable
the override explicitly and restart the API:

```sh
dotnet user-secrets set "Development:AllowAdminSurveyOverride" "true" --project src/ProjectNest.Api
```

Set the value to `false` to disable it. The override is off by default and is
never honored outside the `Development` environment, regardless of the setting.

## Initial administrator

After an authorized operator has applied the Identity database migration, run:

```sh
dotnet run --project src/ProjectNest.Api/ProjectNest.Api.csproj -- identity:init-admin
```

The command interactively prompts for the administrator's name, email, JobPosition, and password. Password input is hidden and must be entered twice. The command refuses to initialize when an administrator already exists. Applying database migrations requires separate explicit approval.

## Local Docker setup

Docker and Docker Compose can run the frontend, API, and a separate PostgreSQL
container locally. This setup uses the ASP.NET Core `Development` environment
and HTTP; it is not intended for deployment.

1. Copy `.env.example` to `.env` and set `POSTGRES_PASSWORD` to a unique
   hexadecimal password (for example, generate one with `openssl rand -hex 32`).
   Keep `.env` private. The password must not contain connection-string
   delimiters such as semicolons.
2. Run `docker compose up --build` and open <http://localhost:5173>.
3. Before using database-backed functionality, an authorized operator must
   separately approve and apply the database migrations. After approval, run
   `docker compose --profile tools run --rm migrate`. This changes the database
   schema; starting Compose normally does not apply migrations.
4. Once the Identity schema exists, initialize the first administrator
   interactively with `docker compose run --rm api identity:init-admin`.

The database, uploaded files, and authentication data-protection keys use
separate Docker volumes and persist when containers stop. Do not remove these
volumes if their data must be retained. Changing `POSTGRES_PASSWORD` in `.env`
does not update the password of an existing PostgreSQL volume.

Local PostgreSQL clients can connect to `127.0.0.1:9090` with database and
user `projectnest` and the `POSTGRES_PASSWORD` from `.env`. The port is not
exposed to other machines.

The frontend is bound to localhost and proxies `/api` to the API container.
The images contain a snapshot of the source; rebuild after changes. Existing
non-Docker development commands and the default Vite proxy remain unchanged.
In development, a bottom-left badge identifies the frontend as `NATIVE` by
default or `DOCKER` when Compose sets `VITE_RUNTIME_ENV=docker`. The badge is
not shown in production builds.
