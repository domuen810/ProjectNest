namespace ProjectNest.Domain.Identity;

public static class JobPositionCatalog
{
    public static IReadOnlyList<JobPositionDefinition> All { get; } =
        Array.AsReadOnly<JobPositionDefinition>(
    [
        new(
            Guid.Parse("a2000000-0000-4000-8000-000000000001"),
            "DESIGN_MANAGER",
            "Design Manager"),
        new(
            Guid.Parse("a2000000-0000-4000-8000-000000000002"),
            "DESIGNER",
            "Designer"),
        new(
            Guid.Parse("a2000000-0000-4000-8000-000000000003"),
            "ENGINEER_MANAGER",
            "Engineer Manager"),
        new(
            Guid.Parse("a2000000-0000-4000-8000-000000000004"),
            "ENGINEER",
            "Engineer"),
        new(
            Guid.Parse("a2000000-0000-4000-8000-000000000005"),
            "QC_INSPECTOR",
            "QC Inspector")
    ]);

    public static JobPositionDefinition? FindByCode(string code) =>
        All.SingleOrDefault(position => string.Equals(position.Code, code, StringComparison.Ordinal));

    public static IReadOnlyList<JobPosition> CreateEntities() =>
        All.Select(position => new JobPosition(position.Id, position.Code, position.Name)).ToArray();
}

public sealed record JobPositionDefinition(Guid Id, string Code, string Name);
