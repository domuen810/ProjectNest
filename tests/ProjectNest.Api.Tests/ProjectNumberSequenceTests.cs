using ProjectNest.Application.Projects;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using ProjectNest.Infrastructure.Persistence;
using ProjectNest.Infrastructure.Projects;

namespace ProjectNest.Api.Tests;

public sealed class ProjectNumberSequenceTests
{
    private sealed class PostgresFactAttribute : FactAttribute
    {
        public PostgresFactAttribute()
        {
            if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("PROJECTNEST_TEST_POSTGRES")))
                Skip = "Set PROJECTNEST_TEST_POSTGRES to an isolated PostgreSQL test database.";
        }
    }

    [Fact]
    public void YearChangesAtAucklandMidnightAndNumbersExpandAfter999()
    {
        var midnight = new DateTime(2026, 12, 31, 11, 0, 0, DateTimeKind.Utc);
        Assert.Equal(2026, ProjectNumbering.CreationYear(midnight.AddSeconds(-1)));
        Assert.Equal(2027, ProjectNumbering.CreationYear(midnight));
        Assert.Equal("AF-ODC-2027-001", ProjectNumbering.Format("AF", "ODC", 2027, 1));
        Assert.Equal("AF-ODC-2026-1000", ProjectNumbering.Format("AF", "ODC", 2026, 1000));
    }

    [PostgresFact]
    public async Task ConcurrentAllocationsAreAtomicAndIndependentByOwnerAndYear()
    {
        var schema = "sequence_test_" + Guid.NewGuid().ToString("N");
        var settings = new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("PROJECTNEST_TEST_POSTGRES"))
        {
            SearchPath = schema, Pooling = false
        };
        var options = new DbContextOptionsBuilder<ProjectNestDbContext>().UseNpgsql(settings.ConnectionString).Options;
        await using var setup = new ProjectNestDbContext(options);
        var quotedSchema = new NpgsqlCommandBuilder().QuoteIdentifier(schema);
        var create = "CREATE SCHEMA " + quotedSchema;
        var drop = "DROP SCHEMA " + quotedSchema + " CASCADE";
        await setup.Database.ExecuteSqlRawAsync(create);
        try
        {
            await setup.Database.ExecuteSqlRawAsync(setup.Database.GenerateCreateScript());
            var brand = new Domain.Brands.Brand("Aster", "AF");
            var otherBrand = new Domain.Brands.Brand("Verde", "VF");
            var mall = new Domain.Malls.Mall("Orchid District Central", "ODC", "Eastford", "905 Orchid Boulevard");
            var otherMall = new Domain.Malls.Mall("Harbor Point", "HBR", "Lakeside", "18 Harbor Way");
            setup.AddRange(brand, otherBrand, mall, otherMall);
            await setup.SaveChangesAsync();

            async Task<long> Allocate(Guid brandId, Guid mallId, int year, bool commit = true)
            {
                await using var db = new ProjectNestDbContext(options);
                await using var transaction = await db.Database.BeginTransactionAsync();
                var number = await new EfProjectNumberSequence(db).NextAsync(brandId, mallId, year, CancellationToken.None);
                if (commit) await transaction.CommitAsync();
                else await transaction.RollbackAsync();
                return number;
            }

            Assert.Equal(1, await Allocate(brand.Id, mall.Id, 2026, false));
            var numbers = await Task.WhenAll(Enumerable.Range(1, 16).Select(_ => Allocate(brand.Id, mall.Id, 2026)));
            Assert.Equal(Enumerable.Range(1, 16).Select(i => (long)i), numbers.Order());
            Assert.Equal(1, await Allocate(brand.Id, mall.Id, 2027));
            Assert.Equal(1, await Allocate(otherBrand.Id, mall.Id, 2026));
            Assert.Equal(1, await Allocate(brand.Id, otherMall.Id, 2026));
            Assert.Equal(17, await Allocate(brand.Id, mall.Id, 2026));
        }
        finally
        {
            await setup.Database.ExecuteSqlRawAsync(drop);
        }
    }
}
