namespace ProjectNest.Application.Projects;

public static class ProjectNumbering
{
    private static readonly TimeZoneInfo Auckland = TimeZoneInfo.FindSystemTimeZoneById("Pacific/Auckland");

    public static int CreationYear(DateTime createdAtUtc) =>
        TimeZoneInfo.ConvertTimeFromUtc(createdAtUtc, Auckland).Year;

    public static string Format(string brandCode, string mallCode, int year, long number) =>
        FormattableString.Invariant($"{brandCode}-{mallCode}-{year:D4}-{number:D3}");
}
