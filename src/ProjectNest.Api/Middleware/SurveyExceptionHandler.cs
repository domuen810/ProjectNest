using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using ProjectNest.Application.Surveys;

namespace ProjectNest.Api.Middleware;

public sealed class SurveyExceptionHandler(ILogger<SurveyExceptionHandler> logger)
    : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        if (exception is SurveyValidationException validationException)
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

        var (statusCode, title) = exception switch
        {
            SurveyNotFoundException => (StatusCodes.Status404NotFound, "Not found"),
            SurveyForbiddenException => (StatusCodes.Status403Forbidden, "Forbidden"),
            SurveyConflictException => (StatusCodes.Status409Conflict, "Conflict"),
            _ => (0, string.Empty)
        };
        if (statusCode == 0)
        {
            return false;
        }

        logger.LogWarning(exception, "Survey operation failed with {StatusCode}.", statusCode);
        httpContext.Response.StatusCode = statusCode;
        await httpContext.Response.WriteAsJsonAsync(
            new ProblemDetails
            {
                Status = statusCode,
                Title = title,
                Detail = exception.Message,
                Instance = httpContext.Request.Path
            },
            cancellationToken);
        return true;
    }
}
