# Development seed data

The `development:seed` command inserts fictional reference records and test
users only in the Development environment. It does not apply migrations.
An administrator must already exist, initialized using the interactive,
one-time `identity:init-admin` command.

Configure `DevelopmentSeed:TestUserPassword` using development user secrets or
an environment variable, then run:

```sh
ASPNETCORE_ENVIRONMENT=Development dotnet run --no-launch-profile --project src/ProjectNest.Api -- development:seed
```

The password is used only when creating a missing test user. Re-running the
command does not reset existing users or their passwords, or overwrite
existing reference records. Review the target database configuration before
running the command. If a seed Brand code belongs to a different existing
Brand, the command reports the conflict instead of associating Stores with it.

## Directory data and migration

Use the Development command above for new databases. It replaces the old placeholder SQL and the two separate Stitch imports. An empty directory receives 10 Brands, 12 Malls, 18 Stores (including two Closed) and 10 contacts. Existing imported Stores are matched on their Brand, Mall and normalized Shop Number. Seed-created Stores also have stable IDs so a corrected Shop Number survives a rerun.

Back up the database before applying `DirectoryAndProjectNumbers`. The migration converts existing Store and Project numbers once. It preserves entity IDs, relationships, Project snapshots and timestamps. Projects are numbered in order of creation time, then ID, per Brand, Mall and Auckland year. An unknown Mall requires a reviewed manual code mapping. Resolve missing Shop Numbers or duplicate identities before retrying a failed migration. An exact rollback requires the pre-migration backup.

The optional `scripts/cleanup-development-placeholders.sql` is limited to the reviewed local fixture IDs and must never run on production data. It deletes Brand A, Mall A, their Stores, the four reviewed Projects and their dependent test records. It checks references and stops on unexpected Projects or linked reports. Run it only against a reviewed pre-migration development backup or database. Apply the cleanup and migration together in one transaction.

```sh
dotnet ef migrations script 20261215080000_AddApplicationUserLastActiveAt DirectoryAndProjectNumbers \
  -p src/ProjectNest.Infrastructure -s src/ProjectNest.Api --no-transactions -o /tmp/directory.sql
psql -X -v ON_ERROR_STOP=1 -1 -d projectnest_dev \
  -f scripts/cleanup-development-placeholders.sql -f /tmp/directory.sql
```

Set `PROJECTNEST_TEST_POSTGRES` to an isolated PostgreSQL connection string to run the concurrency test. It creates and drops its own randomly named schema.

## Workflow review project

Use this optional command after the directory and development accounts have been seeded. Check the local database and file storage settings first. Use an isolated development database or back up the existing one. The command requires Development, the AF / ODC165 store, the seeded Avery North and Rowan Blake accounts, and the workshop catalogue. The document generator requires Python with ReportLab and GNU LibreDWG's `dwgadd`.

```sh
documents=$(mktemp -d)
python3 scripts/development-documents.py "$documents"
ASPNETCORE_ENVIRONMENT=Development dotnet run --no-launch-profile --project src/ProjectNest.Api -- development:workflow "$documents"
```

The command creates a separate training project using the annual project number allocator. It attaches PDFs to the Brand, Mall and survey. Each of the four drawing stages receives a PDF and a matching DWG. The project includes a completed survey, an approved initial design, production order `DEV-ODC165-01`, workshop progress, a block and rework. The order number is reserved for this seed within the development database. On an existing training order, rerunning the command adds missing matching DWGs to revision `001` where the original fixture PDF is present. The files are training documents and do not convey real approval. The command does not apply migrations.

Before applying `ProductionOrderDrawingHistory`, check for projects with multiple existing orders and take a database backup. The migration stops on duplicates and preserves their records for review. It retains existing Workshop associations and adds drawing adoption history. The down migration drops that history, so export it before rolling back after users adopt revisions.

Apply `ProductionWorkshopAndInspections` before reviewing Workshop assignments, confirmations and inspections. Existing Workshop progress, notes where recorded, history and rework retain their original IDs and relationships. Use the seeded development order `DEV-ODC165-01` to review assigning Workshops and recording progress. Assign Staff to Factory for Workshop work or Quality Control for inspections, then grant the individual milestone permissions in Administration. Back up and review the new history and Not Applicable states before a rollback.
