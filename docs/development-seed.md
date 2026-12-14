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
