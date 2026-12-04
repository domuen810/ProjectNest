namespace ProjectNest.Application.Identity;

public sealed class IdentityValidationException(
    IReadOnlyDictionary<string, string[]> errors) : Exception("Identity request validation failed.")
{
    public IReadOnlyDictionary<string, string[]> Errors { get; } = errors;
}

public sealed class IdentityConflictException(string message) : Exception(message)
{
}
