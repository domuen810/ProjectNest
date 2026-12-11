# ProjectNest

## Technical Overview

ProjectNest is an internal web application for managing retail fit-out
projects for cosmetic brands. It is intended to provide a
single source of truth for critical project information across design,
engineering and factory teams, with particular focus on project status,
drawing management and production visibility.

This document provides a high-level view of the existing business
process, the main problems ProjectNest is intended to solve, the MVP
scope, and the proposed architecture and technology stack.

------------------------------------------------------------------------

# 1. Business Lifecycle

The business works with brands through long-term supplier relationships, with projects driven by clients' store opening and renovation plans.

``` text
long-term Supplier Relationship
        ↓
Client Opening Plan
        ↓
Individual Project
        ↓
Site Survey
        ↓
Design & Approval
        ↓
Production
        ↓
Site Construction & Installation
        ↓
Inspection
        ↓
Store Opening
```

A **Store** and a **Project** are different concepts. A store represents a specific brand location within a mall. Over its lifecycle, the same store may have multiple projects, such as a new store project or later renovation projects.

## Project Initiation & Site Survey

A new project is issued by the **client** to the **Team Manager** via email, providing the basic project information. includes the brand, city, mall,
location, area, opening date, client contact, initial
requirements and any available mall drawings.

The **Team Manager Assistant** creates the project in ProjectNest. A
responsible Designer may be assigned at creation or later.
Before design begins, the physical site is surveyed through a
cross-department workflow:

``` text
Manager Assistant issues Survey Work Order
        ↓
Engineering Manager Assistant assigns Survey Personnel
        ↓
Site Survey
        ↓
Sequential Survey Visits
        ↓
Measurement Report Upload
        ↓
Designer explicitly completes Work Order
        ↓
Survey Personnel + Mall Representative sign
        ↓
Survey deliverables uploaded
```

The site survey produces a signed survey pack containing the site measurements, photos, drawings and other relevant information required for design.

## Design, Drawings & Production

The initial design goes through multiple rounds of revisions based on feedback from both the client and the mall. Once approved, the final mall-signed drawing set becomes the basis for developing the detailed construction and production drawings.

``` text
Survey
  ↓
Client Design Direction
  ↓
Concept Design
  ↓
Client Review / Revisions
  ↓
Client Confirmation
  ↓
Mall Submission / Revisions
  ↓
Mall Sign-off
  ↓
Detailed / Production Drawings
```

Existing business practice generally uses **one CAD file together with
one PDF drawing package**. In ProjectNest, a DrawingSet is not a separate
entity: DrawingRevisions are managed under a Project (and drawing stage),
with the associated files retained for traceability.

``` text
Project — Production DrawingRevisions
│
├── R01
├── R02
└── R03
```

The Designer completes and checks the drawing locally before uploading
it to ProjectNest. Once uploaded, the drawing becomes available to the
Factory / Workshop for production.

Further changes may still occur after a drawing has been uploaded. The
Designer chooses how to issue the change according to its impact:

``` text
Change to Current Drawing
│
├── Local / relatively independent change
│   └── Upload revised sheet(s)
│       + identify affected sheet / area
│
└── Wider / related change
    └── Upload updated complete CAD + PDF
        + identify affected sheets
```

ProjectNest maintains an accurate record of drawing changes and the current production information. The Factory can follow the project from the time it is created, with site survey updates, project progress and uploaded documents becoming available as the project develops.

``` text
Project Created
      ↓
Factory gains project visibility
      ↓
Site Survey & Project Updates
      ↓
Documents / Drawings Uploaded
      ↓
Factory follows latest project information
      ↓
Production Drawing Uploaded
      ↓
Production Scheduling
      ↓
Production
```

Production is tracked independently across Carpentry, Painting, Glass, Metal, Electrical, Pre-assembly, and Packing & Shipping Workshops. As production progresses, the Factory can update the current stage and progress in ProjectNest, with photos optionally uploaded to provide additional progress evidence.

## Site Installation & Opening

Factory production and site preparation may run in parallel. The Engineering team coordinates site preparation, mall entry requirements, construction and installation around the planned opening date.

Before opening, the Mall, Client and Company conduct a final inspection. Any identified issues are rectified, and the signed inspection record is retained with the project. After opening, the project enters the warranty and maintenance stage, which is outside the initial MVP.

------------------------------------------------------------------------

# 2. Application Scope & Requirements

Rather than digitising every activity in the company, ProjectNest provides a single, up-to-date source of project information throughout the project lifecycle. Internal teams use the system to update and access project information from project creation through to completion, while clients and mall representatives remain external participants and do not use the system directly.

**Fragmented project information** is one of the main problems. Project information is currently scattered across teams and communication channels. ProjectNest brings it together in one central project view.

**Drawing uncertainty** is another major problem. Drawings may exist in
Designer local files, Email, WeChat and copies distributed to different
teams. Drawing revisions and changes can make it difficult to identify the correct production drawing. ProjectNest maintains the current drawing and its change history.

**Drawing changes during production** need to reflect the actual working
method. Production drawing changes may affect individual sheets or the full drawing set. ProjectNest records both types of changes and their affected areas.

**Production visibility** relies heavily on manual communication. ProjectNest provides real-time visibility into production status and progress.

**Site Survey coordination** between Design and Engineering. ProjectNest need to manages the workflow, assignments, survey documents and signed records.

These problems translate into the following core capabilities:

  -----------------------------------------------------------------------
  Business Need                       ProjectNest Capability
  ----------------------------------- -----------------------------------
  Central project information         Project Management and Core Project
                                      View

  Structured survey coordination      Survey Work Order and Survey
                                      Documents

  Reliable drawing history            Drawing Revisions and Changes

  Controlled drawing changes          Local/Partial Changes and Full
                                      Drawing Updates

  Clear current production            Current Effective Drawing
  information                         Information

  Production visibility               Production Order and Stage Progress

  Historical traceability             Operational history and document
                                      metadata
  -----------------------------------------------------------------------

The MVP focuses on the core operational path:

``` text
Project
   ↓
Site Survey
   ↓
Drawing Management
   ↓
Production Visibility
```

The MVP covers project management, site survey, drawing management and production visibility, supported by authentication, simple RBAC and key operational history. Job Position is distinct from System Role. Recorded history covers project status changes, responsible Designer assignment changes, drawing revision updates and production progress changes; ordinary page views and button clicks are not recorded.

SystemRole and JobPosition are separate predefined catalogs: Users may have multiple SystemRoles, while each User has exactly one JobPosition. Project assignment changes are retained in ProjectAssignment while Project.ResponsibleDesignerId remains the current-assignee reference. ProductionProgressHistory records status transitions without replacing the current ProductionStageProgress status or the independent ReworkRecord history. Each DrawingRevision has at least one associated StoredFile and may have multiple files.

Engineering/site management, procurement, logistics, acceptance, maintenance, finance, notifications, client portal and analytics are deferred to later phases.

Email, WeChat and Phone remain the main communication channels, while ProjectNest records the critical operational information teams need to rely on.

The application should allow a project participant to answer three
questions quickly:

> **Where is the project now?**\
> **Which information or drawing should I use now?**\
> **What has changed?**

------------------------------------------------------------------------

# 3. Architecture & Technology

ProjectNest uses a **Modular Monolith** architecture, keeping the system simple to develop and deploy while maintaining clear boundaries between Projects, Surveys, Drawings, Production and Identity.

``` mermaid
graph TD
    Browser[Web Browser]
    Frontend[React + TypeScript]
    API[ASP.NET Core Web API]
    Application[Application Layer]
    Domain[Domain Layer]
    Infrastructure[Infrastructure Layer]
    DB[(PostgreSQL)]
    Storage[(Private Object Storage)]

    Browser --> Frontend
    Frontend -->|HTTPS / REST / JSON| API
    API --> Application
    Application --> Domain
    Application --> Infrastructure
    Infrastructure --> DB
    Infrastructure --> Storage
```

The backend follows four explicit layers:

-   **API** --- HTTP endpoints, authentication, authorization and
    request/response handling.
-   **Application** --- use cases, validation, workflow orchestration
    and transaction boundaries.
-   **Domain** --- business rules for Projects, Surveys, Drawings and
    Production.
-   **Infrastructure** --- EF Core, PostgreSQL, ASP.NET Core Identity,
    file storage and infrastructure services.

The core domain is organised around:

``` text
Brand
└── Store (Brand in Mall)
    └── Project
        ├── ProjectAssignment (responsible Designer history)
        ├── SurveyWorkOrder
        │   └── 0..* SurveyVisit
        │       ├── SurveyPersonnel
        │       └── 0..* SurveyVisitFile → StoredFile
        ├── DrawingRevision (revision and change history)
        │   └── 1..* DrawingRevisionFile → StoredFile
        └── ProductionOrder
            └── ProductionStageProgress ─ Workshop
                ├── ProductionProgressHistory
                └── ReworkRecord (separate rework history)
```

Structured operational data and `StoredFile` metadata are stored in
**PostgreSQL**. CAD, PDF and image binaries are stored in the file system
or equivalent storage. Storage access remains abstracted from the
business layer; the MVP does not mandate a specific provider.

The current Site Survey implementation uses a private local file-system
provider by default at `src/ProjectNest.Api/App_Data/stored-files`.
`FileStorage__RootPath` overrides the storage root. The directory is outside
the web root and excluded from Git; authorized API endpoints handle downloads.

Authentication uses **ASP.NET Core Identity with secure HttpOnly
cookies** for the internal browser application. MVP authorization uses
simple **role-based access control (RBAC)** with a predefined SystemRole
catalog and many-to-many User assignments; users cannot create roles.
JobPosition is a separate predefined business catalog, with exactly one
required JobPosition per User.

The frontend uses **React + TypeScript** with feature-oriented
organisation. The API uses **REST/JSON**, DTOs, request validation,
appropriate HTTP status codes, Problem Details and OpenAPI/Swagger
documentation.

Testing follows a risk-based strategy, with priority given to drawing revisions and changes, authorization, concurrency, survey workflows and production state.

- Unit tests verify business rules and application logic in isolation.
- Integration tests verify interactions between the ASP.NET Core API, application layer, EF Core and PostgreSQL, including important authorization and workflow scenarios.
- End-to-end (E2E) tests verify selected critical user workflows across the frontend, API and database.

Automated tests are integrated into GitHub Actions so that builds and tests run as part of the Pull Request and CI/CD workflow.

Git and GitHub are used from the start. Development follows feature
branches, Pull Requests and code review, with **GitHub Actions** used
for build, automated tests and later deployment. Development, testing
and production configuration are separated, and secrets and connection
strings are kept outside the repository.

  Area                Technology
  ------------------- ----------------------------------------------------
  Frontend            React + TypeScript
  Backend             ASP.NET Core / C#
  ORM                 Entity Framework Core
  Database            PostgreSQL
  File Storage        File system / equivalent storage
  Authentication      ASP.NET Core Identity + secure cookie
  Authorization       Simple RBAC
  API                 REST / JSON
  API Documentation   OpenAPI / Swagger
  Source Control      Git / GitHub
  CI/CD               GitHub Actions
  Cloud Direction     Azure
  Monitoring          Structured logging; Application Insights candidate

The MVP deliberately avoids Microservices, Kubernetes, Redis, RabbitMQ,
Kafka, Event Sourcing and full CQRS. These technologies should only be
introduced if a concrete requirement later justifies the additional
complexity.

Implementation will proceed incrementally through business-oriented
vertical slices:

``` text
Project
→ Survey
→ Drawing Management
→ Drawing Changes
→ Production Visibility
```

Each slice includes its requirement and acceptance criteria, domain/data
changes, API, frontend, validation, automated tests, review and
documentation before it is considered complete.
