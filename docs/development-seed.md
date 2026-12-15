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
