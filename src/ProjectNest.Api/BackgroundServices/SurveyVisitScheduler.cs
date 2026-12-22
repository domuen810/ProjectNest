using ProjectNest.Application.Surveys;

namespace ProjectNest.Api.BackgroundServices;

internal sealed class SurveyVisitScheduler(
    IServiceScopeFactory scopes,
    ILogger<SurveyVisitScheduler> logger) : BackgroundService
{
    private static readonly TimeZoneInfo WorkspaceTimeZone =
        TimeZoneInfo.FindSystemTimeZoneById("Pacific/Auckland");

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        do
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var surveys = scope.ServiceProvider.GetRequiredService<ISurveyRepository>();
                var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, WorkspaceTimeZone));
                await surveys.StartDueVisitsAsync(today, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
            catch (SurveyConflictException)
            {
                // A concurrent survey change won. Evaluate the current Visit again on the next tick.
            }
            catch (Exception exception)
            {
                logger.LogError(exception, "Could not start scheduled survey visits.");
            }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
