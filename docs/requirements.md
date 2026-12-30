# ProjectNest Requirements

## MVP Scope

The MVP focuses on the core operational workflow from project creation through design and factory production visibility.

The MVP includes:

* Authentication and role-based access
* Internal User accounts and simple RBAC using a predefined SystemRole catalog
* A predefined JobPosition catalog; every User has exactly one JobPosition, independent of their SystemRoles
* Project creation and assignment
* Site survey workflow and survey documents
* Project-scoped drawing revisions and drawing changes; a DrawingSet is not a separate entity
* Production order and production progress
* Core project information view
* Key operational history and audit metadata
* `StoredFile` metadata for survey and drawing files
* At least one StoredFile association for each DrawingRevision; revisions may have multiple files

The following areas are outside the initial MVP:

* Engineering and site construction management
* Procurement and third-party supplier tracking
* Logistics
* Final acceptance
* Warranty and maintenance
* Finance
* Client portal
* Analytics and reporting

## Core Business Requirements

### Project Management

* Internal users can create and maintain projects using the basic information provided by the client.
* ProjectNature (`New`, `Renovation`) and ProjectCategory (`PermanentCounter`, `IndependentBeautyRoom`) are separate dimensions.
* PermanentCounter projects require a CounterType (`FullIsland`, `HalfIsland`, `CombinedCounter`, `WallCounter`); temporary counters are optional configuration, not separate Projects or categories.
* Independent beauty-room Projects are separate Projects and have no direct Project-to-Project relationship.
* Project payment allocation is represented by structured Brand and Mall percentages totaling 100%; this is not contract instalment scheduling.
* A project may be created without a responsible Designer; a Designer can be assigned later.
* A newly assigned responsible Designer must be an active User with the `DESIGNER` JobPosition.
* Changes to the responsible Designer are retained as history.
* After first assignment, a Project cannot be left unassigned; changing assignment ends the prior history record and adds a new one.
* Internal teams can view the current project status and key project information.
* Pausing or cancelling a Project requires a reason; other status changes do not require one.
* An Active Project may be paused, cancelled, or completed; a Paused Project may be resumed or cancelled. Cancelled and Completed Projects do not transition further.
* Store remains a separate Brand-in-Mall location with lifecycle `PreOpening`, `Open`, `Closed` and a one-to-many relationship to Project; counter classification belongs to Project.
* Brand and Mall each require a full Name and a manually entered Code. Codes use ASCII letters and digits, are stored uppercase and are globally unique within each entity type. Changing a Brand Code regenerates the codes of all linked Stores in the same transaction. A Store or Saved Contact locks its Mall Code, including inactive records.
* Mall City, Address and site access instructions can be updated. Brand and Mall creation supports saved contacts and private reference files. Each file may be up to 50 MB. Both forms accept PDF, DWG and XLSX, and Brands also accept ZIP.
* Staff can view directory records and download linked files. Administrators and managers can also create, edit, activate and deactivate records. Deactivation preserves history and prevents selection for new work.
* A Store requires a Brand, Mall, Shop Number and Store Type. The server generates `BrandCode-MallCode-ShopNumber`. Trim surrounding whitespace, preserve internal characters and leading zeroes, and uppercase the generated code. Both Store Code and the case-insensitive Brand, Mall and Shop Number combination must be unique across all statuses.
* Correcting a Shop Number regenerates the Store Code. A change of Brand or Mall requires a new Store. Reopen a Closed Store to reuse its combination.
* Select Brand and Mall before choosing a matching Store by its code. A new Project requires an active Brand, active Mall and a complete PreOpening or Open Store. The server checks all three IDs and copies the current Shop Number to an independent snapshot. A deliberate Project reassignment takes a fresh snapshot. Editing the same Project or correcting its Store does not change the snapshot.
* At Project creation, Project Category is set by the selected Store Type. Changing a Store's type later does not rewrite historical Project categories.
* Project Number uses `BrandCode-MallCode-YYYY-NNN`. Creation time in Pacific/Auckland determines the year. Each Brand and Mall pair starts at 001 each year. The sequence continues through 1000 and beyond. Deleting a Project never makes its number available again. Reassignment and directory changes preserve the number.
* Directory registers use a shared vertical Actions menu. Brand and Mall actions include View Details, Edit and Activate or Deactivate. Store actions include View Details, Edit and the applicable Open, Close or Reopen transition.
* A SavedContact belongs to one active Brand or Mall at creation. Its owner remains fixed. Name is required. Position, phone and email are optional. Administrators and managers may edit, deactivate or reactivate a contact. Staff may view it. Inactive contacts are excluded from new selections. Editing a directory contact leaves existing Project snapshots intact.

### Site Survey

* A Project can have multiple Site Survey Work Orders throughout its lifecycle.
* The user selects a Visit Type for every Visit, including Visit 1. The choices are Initial Survey (`InitialSurvey`), Re-measurement (`ReMeasurement`), and Follow-up Survey (`FollowUpSurvey`).
* The Work Order displays the type of the most recently created Visit, independent of its planned date and status. Adding a Visit preserves all previous Visit types.
* Each Survey Work Order can contain multiple sequential Survey Visits.
* SurveyWorkOrder statuses are `Planned`, `InProgress`, `Paused`, `Completed`, and `Cancelled`; SurveyVisit statuses are `Planned`, `InProgress`, `Completed`, and `Cancelled`.
* Each SurveyWorkOrder has an automatically assigned number that is unique across Projects. Its display label appends the Project Number, for example `SV001-VF-SKP-2026-001`.
* A Project may have one non-cancelled Survey Work Order, including a completed one. A replacement Work Order is permitted only after cancellation.
* A SurveyWorkOrder contains one or more SurveyVisits; its first visit is created with the work order, and each visit requires a planned measurement date and at least one survey person.
* A Work Order may have multiple `Planned` Visits and at most one `InProgress` Visit. Visits follow creation order.
* A Visit is created as `Planned` and advances automatically to `InProgress` on or after its planned date in Auckland time, once all earlier Visits are completed or cancelled. Paused Work Orders hold planned Visits until resumed. Confirmation follows the same Visit order. Completing a Visit does not complete its parent Work Order.
* SurveyWorkOrder creation time is system-generated; the planned measurement date is recorded on its SurveyVisit.
* Each visit may link multiple StoredFiles, while the work order may link at most one final report StoredFile.
* Each Visit separates the Survey Pack used before measuring from Visit Results produced on site. Blank and completed survey forms use distinct categories. A Visit Results download includes the Visit Report when available.
* Survey personnel are recorded per SurveyVisit using name and phone; they are not Users and may differ between visits.
* STAFF may read survey work orders and download associated files across projects. For survey maintenance, a STAFF member must be the assigned Designer or have an active Engineering assignment on the project.
* Administrators and managers can cancel an unstarted planned work order directly from the register. Cancelled work orders and their visits remain in the history.
* Only the project's currently assigned responsible Designer can confirm a SurveyVisit and submit the final survey report.
* After uploading the measurement report, the responsible Designer must explicitly select `Complete Work Order`. Uploading the report or completing all Visits never automatically completes the Work Order.
* The Work Order remains unfinished until the responsible Designer manually confirms completion, subject to the existing requirement that it has a report and no unfinished Visits.
* Add re-measurement and follow-up as Visits to the existing Work Order before completing it. A completed Work Order remains closed and blocks creating another.
* A paused work order resumes to its previous status. Cancelling a work order also cancels its unfinished visits; records are retained.
* The signed survey pack and related survey documents can be stored with the project.

The Surveys register opens a creation dialog. Saving creates the numbered order with Visit 1. Requirement files are attached to that Visit. The editable preview opens at `/surveys/work-orders/preview?workOrderId=<id>`.

### Drawing Management

* Drawing revisions are retained under a Project; "drawing set" describes the drawing package, not a separate entity.
* DrawingStage is `InitialDesign`, `MallSigned`, `Construction`, or `ProductionOrder`; `MallSigned` represents Mall approval.
* Users can clearly identify the current drawing used for production.
* DrawingRevision retains ChangeReason, ChangeSummary, FeedbackOrChangeRequest, and AffectedPagesOrAreas as text; affected pages or areas are not separate entities.
* Each DrawingRevision has at least one StoredFile. Production Order drawing revisions require both a PDF and a DWG file.
* Previous drawing revisions and change records remain accessible.

### Production Visibility

* Production information is linked to the relevant project and production drawing.
* New production orders receive an OrderNumber in the format `PO-<ProjectNumber>` at creation. Existing order numbers are retained.
* ProductionOrder status is `Planned`, `InProduction`, `Completed`, or `Cancelled`.
* Each ProductionOrder has at most one ProductionStageProgress per Workshop.
* Workshop progress can start independently and overlap with progress in other Workshops.
* Workshop is a fixed catalogue of seven MVP operations: Carpentry, Painting, Glass, Metal, Electrical, Pre-assembly, and Packing & Shipping; arbitrary entries cannot be created or renamed. ProductionStageProgress status includes `Blocked`.
* Whether an existing counter requires demolition is a Project-level Boolean option for Engineering work planning; no reason is required when demolition is not selected.
* Factory users can update Workshop progress.
* Internal users can view the latest production status without relying on manual communication.

## Important Business Rules

* A project represents a specific piece of work for a store, such as a new store or renovation. A store may have multiple projects over time.
* ProjectNature and ProjectCategory are independent; a temporary counter is not a Project.
* A project may initially have no responsible Designer and can be assigned one later.
* Responsible Designer assignment changes are retained as history.
* A Site Survey Work Order belongs to one project.
* A SurveyWorkOrder can contain Visits of different types. A completed Work Order cannot accept additional Visits.
* SurveyWorkOrder additionally supports the `Paused` status.
* SurveyPersonnel belongs to a SurveyVisit and records only name and phone; it has no User relationship.
* The signed survey pack is retained as part of the project record.
* The final mall-signed drawing revisions and their associated files are retained as part of the project record; there is no separate DrawingSet entity.
* Production drawings are developed based on the final mall-signed drawing set.
* The current production drawing must be clearly identifiable.
* Previous drawing revisions must remain accessible and must not be overwritten.
* Drawing changes must record the affected sheets, pages or areas.
* Each DrawingRevision must retain ChangeReason, ChangeSummary, FeedbackOrChangeRequest, and AffectedPagesOrAreas.
* Factory production information must be linked to the relevant project and production drawing.
* Production progress is tracked per ProductionOrder and Workshop, not at individual fixture level.
* Changes to measured area require a recorded reason.
* Users can be deactivated and reactivated; deactivation does not delete a User.
* Each Project's Brand/Mall payment percentages total 100%; the values describe cost allocation, not instalments.
* Job Position is distinct from System Role. The MVP uses simple role-based access control (RBAC).
* SystemRole is a predefined catalog; users cannot create roles. A User may have multiple SystemRoles, and User-SystemRole is many-to-many.
* JobPosition is a separate predefined catalog. Every User has exactly one required JobPosition; it does not itself grant permissions.
* The fixed SystemRole catalog contains `ADMIN`, `MANAGER`, and `STAFF`, centrally defined in `src/ProjectNest.Domain/Identity/SystemRoleCatalog.cs`.
* `ADMIN` may perform all business operations and manage users, SystemRole assignments, JobPosition assignments, and Brands/Malls. ADMIN is not restricted by project ownership.
* `MANAGER` may manage all Projects, surveys, drawings, production, and Brands/Malls, but may not manage users or SystemRole assignments.
* `STAFF` may view Project, Survey, Drawing and Production records and associated files. Editing requires the applicable project assignment and any independently granted permission.
* Administrators and managers can assign active staff to Engineering, Factory and Quality Control within a project. Each active assignment is unique per project, stage and user. Ending an assignment retains its start, end and actors. Stage assignments are separate from the Responsible Designer.
* The eight independently assigned milestone permissions cover design approval, production order creation, workshop assignment and progress, pre-assembly inspection, final production approval, and first/final quality inspection. `ADMIN` can perform these operations without an individual grant. `MANAGER` and `STAFF` require the corresponding grant; the assigned-project restriction for `STAFF` still applies. JobPosition does not grant these permissions.
* The fixed JobPosition catalog contains `DESIGN_MANAGER`, `DESIGNER`, `ENGINEER_MANAGER`, `ENGINEER`, and `QC_INSPECTOR`. SystemRole and JobPosition assignments are independent.
* Administrators create internal accounts with an initial password, one job position, at least one system role and optional milestone permissions in one transaction. No email invitation is sent. Deactivation ends access and retains records. Reactivation restores the same account and its existing assignments.
* The first administrator is created through a one-time interactive CLI that collects name, email, password, and one JobPosition, assigns ADMIN automatically, and refuses to initialize when an administrator already exists. It must not use a default or hard-coded password.
* Key operational history records Project status changes, responsible Designer assignment changes, DrawingRevision updates, and ProductionStageProgress changes.
* Project assignment history records ProjectId, DesignerUserId, AssignedAt, EndedAt and AssignedByUserId; Project.ResponsibleDesignerId continues to identify the current responsible Designer.
* ProductionProgressHistory records ProductionStageProgressId, PreviousStatus, NewStatus, ChangedAt and ChangedByUserId. ProductionStageProgress retains the current status; ReworkRecord remains a separate rework history.
* Existing generic audit fields, such as `CreatedByUserId` and `UpdatedByUserId`, are retained on Domain entities where they already exist and are not required on every Domain entity. Audit metadata population and handling will be managed centrally in the Application/Infrastructure layers in a later implementation stage. Explicit actor IDs in business-history records remain separate and unchanged.
* Ordinary page views and button clicks are not recorded as operational history.
* A drawing version update is recorded as a new DrawingRevision; previous revisions are not overwritten.

## File Storage

`StoredFile` stores file metadata and can be associated with records such as `DrawingRevision` and `SurveyVisit`. File binaries are stored in the file system or equivalent storage; no specific storage provider is required by the MVP.

Each DrawingRevision must be associated with at least one StoredFile and may have multiple associated files, such as PDF and CAD files.
