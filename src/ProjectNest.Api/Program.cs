using System.Security.Claims;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using ProjectNest.Api.Authorization;
using ProjectNest.Api.BackgroundServices;
using ProjectNest.Application.Contacts;
using ProjectNest.Infrastructure.Contacts;
using ProjectNest.Api.Development;
using ProjectNest.Api.Endpoints;
using ProjectNest.Api.Middleware;
using ProjectNest.Application.Files;
using ProjectNest.Application.Identity;
using ProjectNest.Application.Projects;
using ProjectNest.Application.Stores;
using ProjectNest.Application.Surveys;
using ProjectNest.Domain.Identity;
using ProjectNest.Infrastructure.Files;
using ProjectNest.Infrastructure.Identity;
using ProjectNest.Infrastructure.Persistence;
using ProjectNest.Infrastructure.Projects;
using ProjectNest.Infrastructure.Stores;
using ProjectNest.Infrastructure.Surveys;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();
builder.Services.AddAntiforgery();
builder.Services.AddValidation();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<IdentityExceptionHandler>();
builder.Services.AddExceptionHandler<SurveyExceptionHandler>();

builder.Services.AddDbContext<ProjectNestDbContext>(options =>
    options.UseNpgsql(
        builder.Configuration.GetConnectionString("ProjectNestDatabase")));

builder.Services
    .AddIdentity<ApplicationUser, ApplicationRole>(options =>
    {
        options.User.RequireUniqueEmail = true;
        options.Lockout.MaxFailedAccessAttempts = 5;
        options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
    })
    .AddEntityFrameworkStores<ProjectNestDbContext>()
    .AddDefaultTokenProviders();

builder.Services.ConfigureApplicationCookie(options =>
{
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
        ? CookieSecurePolicy.SameAsRequest
        : CookieSecurePolicy.Always;
    options.SlidingExpiration = true;
    options.Events.OnRedirectToLogin = context =>
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return Task.CompletedTask;
    };
    options.Events.OnRedirectToAccessDenied = context =>
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return Task.CompletedTask;
    };
});

builder.Services.Configure<SecurityStampValidatorOptions>(options =>
{
    options.ValidationInterval = TimeSpan.Zero;
});

builder.Services.AddAuthorizationBuilder()
    .AddPolicy(SystemRoleCatalog.Permissions.ViewProjects, policy =>
        policy.AddRequirements(new PermissionRequirement(
            SystemRoleCatalog.Permissions.ViewProjects)))
    .AddPolicy(SystemRoleCatalog.Permissions.ManageProjects, policy =>
        policy.AddRequirements(new PermissionRequirement(
            SystemRoleCatalog.Permissions.ManageProjects)))
    .AddPolicy(SystemRoleCatalog.Permissions.ViewDirectory, policy =>
        policy.AddRequirements(new PermissionRequirement(
            SystemRoleCatalog.Permissions.ViewDirectory)))
    .AddPolicy(SystemRoleCatalog.Permissions.ManageDirectory, policy =>
        policy.AddRequirements(new PermissionRequirement(
            SystemRoleCatalog.Permissions.ManageDirectory)));
builder.Services.AddSingleton<IAuthorizationHandler, PermissionAuthorizationHandler>();

builder.Services.AddScoped<IdentityManagementService>();
builder.Services.AddScoped<IIdentityManagementService>(
    services => services.GetRequiredService<IdentityManagementService>());
builder.Services.AddScoped<DevelopmentSeedService>();
builder.Services.AddScoped<IContactService, EfContactService>();
builder.Services.AddScoped<IAdminBootstrapService>(
    services => services.GetRequiredService<IdentityManagementService>());
builder.Services.AddScoped<IIdentityAuthenticationService, IdentityAuthenticationService>();
builder.Services.AddScoped<IProjectLifecycleTimelineRepository, EfProjectLifecycleTimelineRepository>();
builder.Services.AddScoped<IProjectLifecycleTimelineService, ProjectLifecycleTimelineService>();
builder.Services.AddScoped<IProjectCreationReferenceService, EfProjectCreationReferenceService>();
builder.Services.AddScoped<IProjectNumberSequence, EfProjectNumberSequence>();
builder.Services.AddScoped<IStoreCreationRepository, EfStoreCreationRepository>();
builder.Services.AddScoped<StoreCreationService>();
builder.Services.AddScoped<ISurveyRepository, EfSurveyRepository>();
builder.Services.AddScoped<ISurveyService, SurveyService>();
builder.Services.AddHostedService<SurveyVisitScheduler>();
builder.Services.AddSingleton<IStoredFileStorage>(_ =>
{
    var storagePath = builder.Configuration["FileStorage:RootPath"];
    if (string.IsNullOrWhiteSpace(storagePath))
    {
        storagePath = Path.Combine(
            builder.Environment.ContentRootPath,
            "App_Data",
            "stored-files");
    }

    return new LocalStoredFileStorage(storagePath);
});

var app = builder.Build();

if (args is ["identity:init-admin"])
{
    try
    {
        await RunAdministratorBootstrapAsync(app.Services);
    }
    catch (IdentityConflictException exception)
    {
        Console.Error.WriteLine(exception.Message);
        Environment.ExitCode = 1;
    }
    catch (IdentityValidationException exception)
    {
        foreach (var (field, errors) in exception.Errors)
        {
            foreach (var error in errors)
            {
                Console.Error.WriteLine($"{field}: {error}");
            }
        }

        Environment.ExitCode = 1;
    }
    catch (InvalidOperationException exception)
    {
        Console.Error.WriteLine(exception.Message);
        Environment.ExitCode = 1;
    }

    return;
}

if (args is ["development:survey-review"])
{
    if (!app.Environment.IsDevelopment())
        throw new InvalidOperationException("Survey review data requires Development.");
    using var scope = app.Services.CreateScope();
    var seed = ActivatorUtilities.CreateInstance<DevelopmentWorkflowSeed>(scope.ServiceProvider);
    Console.WriteLine(await seed.AddSurveyReviewOrderAsync());
    return;
}

if (args is ["development:workflow", var documents])
{
    if (!app.Environment.IsDevelopment())
        throw new InvalidOperationException("Workflow data requires Development.");
    using var scope = app.Services.CreateScope();
    var seed = ActivatorUtilities.CreateInstance<DevelopmentWorkflowSeed>(scope.ServiceProvider);
    Console.WriteLine(await seed.RunAsync(documents));
    return;
}

if (args is ["development:workflow-users"])
{
    if (!app.Environment.IsDevelopment())
        throw new InvalidOperationException("Workflow test users require Development.");
    using var scope = app.Services.CreateScope();
    var seed = ActivatorUtilities.CreateInstance<DevelopmentWorkflowUsers>(scope.ServiceProvider);
    await seed.RunAsync(app.Configuration["DevelopmentSeed:WorkflowUserPassword"], CancellationToken.None);
    return;
}

if (args is ["development:seed"])
{
    if (!app.Environment.IsDevelopment())
    {
        throw new InvalidOperationException(
            "Development seed data can only be executed in the Development environment.");
    }

    using var scope = app.Services.CreateScope();
    var result = await scope.ServiceProvider
        .GetRequiredService<DevelopmentSeedService>()
        .SeedAsync(
            app.Configuration["DevelopmentSeed:TestUserPassword"] ?? string.Empty,
            CancellationToken.None);

    Console.WriteLine(
        "Development seed complete: " +
        $"{result.BrandsAdded} Brands, {result.MallsAdded} Malls, " +
        $"{result.StoresAdded} Stores, {result.ContactsAdded} Saved Contacts, " +
        $"{result.SystemRolesAdded} System Roles, " +
        $"{result.JobPositionsAdded} Job Positions, " +
        $"{result.UsersAdded} Users added, {result.UsersSkipped} existing Users skipped.");
    return;
}

app.UseExceptionHandler();
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();
app.UseAuthentication();
app.UseAuthorization();
app.UseAntiforgery();

if (app.Environment.IsDevelopment())
{
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/openapi/v1.json", "ProjectNest API v1");
    });
}

app.MapStoreEndpoints();
app.MapDirectoryEndpoints();
app.MapProjectEndpoints();
app.MapProjectWorkspaceEndpoints();
app.MapProjectReferenceEndpoints();
app.MapOperationalReadEndpoints();
app.MapDrawingWriteEndpoints();
app.MapWorkflowEndpoints();
app.MapProjectLifecycleTimelineEndpoints();
app.MapSurveyEndpoints();
app.MapIdentityEndpoints();

app.Run();

static async Task RunAdministratorBootstrapAsync(IServiceProvider services)
{
    using var scope = services.CreateScope();
    var bootstrapService = scope.ServiceProvider.GetRequiredService<IAdminBootstrapService>();
    var catalogService = scope.ServiceProvider.GetRequiredService<IIdentityManagementService>();

    Console.Write("Administrator name: ");
    var name = Console.ReadLine() ?? string.Empty;
    Console.Write("Administrator email: ");
    var email = Console.ReadLine() ?? string.Empty;

    var positions = await catalogService.GetJobPositionsAsync(CancellationToken.None);
    Console.WriteLine("Select the administrator's job position:");
    for (var index = 0; index < positions.Count; index++)
    {
        Console.WriteLine($"{index + 1}. {positions[index].Name} ({positions[index].Code})");
    }

    Console.Write("Job position number: ");
    if (!int.TryParse(Console.ReadLine(), out var selection) ||
        selection < 1 ||
        selection > positions.Count)
    {
        throw new InvalidOperationException("A valid job position selection is required.");
    }

    var password = ReadHiddenPassword("Administrator password: ");
    var passwordConfirmation = ReadHiddenPassword("Confirm password: ");
    if (!string.Equals(password, passwordConfirmation, StringComparison.Ordinal))
    {
        throw new InvalidOperationException("The passwords do not match.");
    }

    var administrator = await bootstrapService.InitializeAdministratorAsync(
        name,
        email,
        password,
        positions[selection - 1].Code,
        CancellationToken.None);
    Console.WriteLine($"Administrator '{administrator.Email}' was created successfully.");
}

static string ReadHiddenPassword(string prompt)
{
    Console.Write(prompt);
    var password = new System.Text.StringBuilder();
    while (true)
    {
        var key = Console.ReadKey(intercept: true);
        if (key.Key == ConsoleKey.Enter)
        {
            Console.WriteLine();
            return password.ToString();
        }

        if (key.Key == ConsoleKey.Backspace)
        {
            if (password.Length > 0)
            {
                password.Length--;
            }

            continue;
        }

        if (!char.IsControl(key.KeyChar))
        {
            password.Append(key.KeyChar);
        }
    }
}

public partial class Program
{
}
