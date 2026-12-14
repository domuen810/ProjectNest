namespace ProjectNest.Domain.Identity;

public static class MilestonePermissionCatalog
{
    public static IReadOnlyList<MilestonePermissionDefinition> All { get; } =
        Array.AsReadOnly<MilestonePermissionDefinition>(
        [
            new("design.approval", "Design Approval"),
            new("production.order.create", "Create Production Order"),
            new("production.workshop.assign", "Workshop Responsibility Assignment"),
            new("production.workshop.progress", "Workshop Progress Update"),
            new("production.workshop.confirm", "Workshop Completion Confirmation"),
            new("production.preassembly.inspect", "Pre-assembly Inspection"),
            new("production.final.approve", "Final Production Approval"),
            new("production.quality.first.inspect", "First Quality Inspection"),
            new("production.quality.final.inspect", "Final Quality Inspection")
        ]);

    public static MilestonePermissionDefinition? FindByCode(string code) =>
        All.SingleOrDefault(permission =>
            string.Equals(permission.Code, code, StringComparison.Ordinal));
}

public sealed record MilestonePermissionDefinition(string Code, string Name);
