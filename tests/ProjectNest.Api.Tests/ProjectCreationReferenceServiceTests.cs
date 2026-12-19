using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ProjectNest.Api.Endpoints;
using ProjectNest.Application.Projects;
using ProjectNest.Application.Contacts;
using ProjectNest.Infrastructure.Contacts;
using ProjectNest.Domain.Contacts;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Malls;
using ProjectNest.Infrastructure.Persistence;
using ProjectNest.Infrastructure.Projects;

namespace ProjectNest.Api.Tests;

public sealed class ProjectCreationReferenceServiceTests
{
    [Fact]
    public async Task ContactMaintenance_PreservesOwnerAndRestrictsNewSelections()
    {
        await using var db = CreateContext();
        var mall = new Mall("Central", "CT", "City", "High Street");
        db.Malls.Add(mall);
        await db.SaveChangesAsync();
        var service = new EfContactService(db);
        var references = new EfProjectCreationReferenceService(db);
        var input = new ContactInput(null, mall.Id, " Pat ", null, "123", null);
        await Assert.ThrowsAsync<ArgumentException>(() => service.CreateAsync(input with { BrandId = Guid.NewGuid() }, default));
        var contact = await service.CreateAsync(input, default);
        Assert.Equal("Pat", contact.Name);
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.UpdateAsync(contact.Id, new ContactDetails("Pat", null, null, "invalid"), default));
        await service.UpdateAsync(contact.Id, new ContactDetails("Pat Lee", "Lead", null, "pat@example.test"), default);
        await service.SetActiveAsync(contact.Id, false, default);
        db.ChangeTracker.Clear();
        Assert.Empty(await references.GetContactsAsync(null, mall.Id, default));
        var active = await service.SetActiveAsync(contact.Id, true, default);
        Assert.Equal(mall.Id, active!.MallId);
        Assert.Equal("Pat Lee", Assert.Single(await references.GetContactsAsync(null, mall.Id, default)).Name);
        (await db.Malls.SingleAsync()).Deactivate();
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<ArgumentException>(() => service.CreateAsync(input, default));
    }

    [Fact]
    public async Task CreationReferenceEndpoints_RequireProjectManagementPermission()
    {
        var builder = WebApplication.CreateBuilder();
        builder.Services.AddAntiforgery();
        builder.Services.AddDbContext<ProjectNestDbContext>(
            options => options.UseInMemoryDatabase(Guid.NewGuid().ToString()));
        builder.Services.AddScoped<IProjectCreationReferenceService, EfProjectCreationReferenceService>();
        await using var app = builder.Build();
        app.MapProjectReferenceEndpoints();

        var endpoints = ((IEndpointRouteBuilder)app).DataSources
            .SelectMany(source => source.Endpoints)
            .OfType<RouteEndpoint>()
            .ToArray();
        var writes = endpoints.Where(endpoint => endpoint.RoutePattern.RawText!.StartsWith("/api/contacts") &&
            !endpoint.Metadata.GetMetadata<HttpMethodMetadata>()!.HttpMethods.Contains("GET")).ToArray();
        Assert.Equal(3, writes.Length);
        Assert.All(writes, endpoint => Assert.Contains(endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>(),
            data => data.Policy == SystemRoleCatalog.Permissions.ManageDirectory));
        foreach (var route in new[] { "/api/project-reference/designers", "/api/project-reference/contacts" })
        {
            var endpoint = Assert.Single(endpoints, candidate => candidate.RoutePattern.RawText == route);
            Assert.Contains(endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>(),
                data => data.Policy == SystemRoleCatalog.Permissions.ManageProjects);
        }
    }

    [Fact]
    public async Task Designers_IncludeOnlyActiveUsersInDesignerPosition()
    {
        await using var db = CreateContext();
        var designer = JobPositionCatalog.CreateEntities().Single(position => position.Code == "DESIGNER");
        var manager = JobPositionCatalog.CreateEntities().Single(position => position.Code == "DESIGN_MANAGER");
        db.Entry(designer).Property(position => position.Id).CurrentValue = Guid.NewGuid();
        var active = new User("Active Designer", "active@example.test", designer);
        var inactive = new User("Inactive Designer", "inactive@example.test", designer);
        inactive.Deactivate();
        var other = new User("Manager", "manager@example.test", manager);
        db.JobPositions.AddRange(designer, manager);
        db.ProjectUsers.AddRange(active, inactive, other);
        await db.SaveChangesAsync();
        var service = new EfProjectCreationReferenceService(db);

        var options = await service.GetDesignersAsync(CancellationToken.None);
        Assert.Equal([active.Id], options.Select(option => option.Id));
        Assert.True(await service.IsEligibleDesignerAsync(active.Id, CancellationToken.None));
        Assert.False(await service.IsEligibleDesignerAsync(inactive.Id, CancellationToken.None));
        Assert.False(await service.IsEligibleDesignerAsync(other.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Contacts_AreRestrictedToActiveContactsOfSelectedOwner()
    {
        await using var db = CreateContext();
        var brand = Guid.NewGuid();
        var mall = Guid.NewGuid();
        var brandContact = new SavedContact(brand, null, "Brand Contact");
        var mallContact = new SavedContact(null, mall, "Mall Contact");
        var inactive = new SavedContact(brand, null, "Inactive Contact");
        inactive.Deactivate();
        db.SavedContacts.AddRange(brandContact, mallContact, inactive);
        await db.SaveChangesAsync();
        var service = new EfProjectCreationReferenceService(db);

        var brandOptions = await service.GetContactsAsync(brand, null, CancellationToken.None);
        var mallOptions = await service.GetContactsAsync(null, mall, CancellationToken.None);
        Assert.Equal([brandContact.Id], brandOptions.Select(contact => contact.Id));
        Assert.Equal([mallContact.Id], mallOptions.Select(contact => contact.Id));
    }

    [Fact]
    public async Task MallEligibility_RequiresAnActiveMall()
    {
        await using var db = CreateContext();
        var active = new Mall("Active Mall", "AM", "Example City", "1 Example Street");
        var inactive = new Mall("Inactive Mall", "IM", "Example City", "2 Example Street");
        inactive.Deactivate();
        db.Malls.AddRange(active, inactive);
        await db.SaveChangesAsync();
        var service = new EfProjectCreationReferenceService(db);

        Assert.True(await service.IsActiveMallAsync(active.Id, CancellationToken.None));
        Assert.False(await service.IsActiveMallAsync(inactive.Id, CancellationToken.None));
        Assert.False(await service.IsActiveMallAsync(Guid.NewGuid(), CancellationToken.None));
    }

    private static ProjectNestDbContext CreateContext() =>
        new(new DbContextOptionsBuilder<ProjectNestDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);
}
