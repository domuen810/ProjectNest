using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using ProjectNest.Application.Identity;

namespace ProjectNest.Api.Middleware;

public sealed class IdentityExceptionHandler(ILogger<IdentityExceptionHandler> logger)
    : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        if (exception is IdentityValidationException validationException)
        {
            httpContext.Response.StatusCode = StatusCodes.Status400BadRequest;
            await httpContext.Response.WriteAsJsonAsync(
                new ValidationProblemDetails(
                    validationException.Errors.ToDictionary(
                        entry => entry.Key,
                        entry => entry.Value))
                {
                    Status = StatusCodes.Status400BadRequest,
                    Instance = httpContext.Request.Path
                },
                cancellationToken);
            return true;
        }

        if (exception is IdentityConflictException conflictException)
        {
            logger.LogWarning(exception, "Identity operation conflict.");
            httpContext.Response.StatusCode = StatusCodes.Status409Conflict;
            await httpContext.Response.WriteAsJsonAsync(
                new ProblemDetails
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "Conflict",
                    Detail = conflictException.Message,
                    Instance = httpContext.Request.Path
                },
                cancellationToken);
            return true;
        }

        return false;
    }
}
