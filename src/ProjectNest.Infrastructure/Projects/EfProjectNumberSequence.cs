using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Projects;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Infrastructure.Projects;

public sealed class EfProjectNumberSequence(ProjectNestDbContext db) : IProjectNumberSequence
{
    public async Task<long> NextAsync(Guid brandId, Guid mallId, int year, CancellationToken cancellationToken)
    {
        if (db.Database.CurrentTransaction is null)
            throw new InvalidOperationException("Allocate the number in the Project creation transaction.");

        // PostgreSQL serializes concurrent increments only for the same counter.
        var values = await db.Database.SqlQuery<long>($"""
            INSERT INTO "ProjectNumberCounters" ("BrandId", "MallId", "Year", "LastValue")
            VALUES ({brandId}, {mallId}, {year}, 1)
            ON CONFLICT ("BrandId", "MallId", "Year") DO UPDATE
            SET "LastValue" = "ProjectNumberCounters"."LastValue" + 1
            RETURNING "LastValue" AS "Value"
            """).ToListAsync(cancellationToken);
        return values.Single();
    }
}
