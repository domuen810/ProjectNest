namespace ProjectNest.Domain.Production;

public sealed record WorkshopReadiness(string Name, ProductionStageStatus Status, DateTime? LastStatusChange);

public sealed record ProductionReadiness(bool PreassemblyReady, bool PreassemblyPassed, bool AllWorkshopsAccounted,
    bool FinalQualityCompleted)
{
    public bool CanApproveFinal => AllWorkshopsAccounted && PreassemblyPassed && FinalQualityCompleted;

    public static ProductionReadiness Evaluate(IReadOnlyCollection<WorkshopReadiness> workshops,
        ProductionMilestoneOutcome? latestPreassemblyOutcome, DateTime? latestPreassemblyAt, bool finalQualityCompleted)
    {
        bool AccountedFor(string name)
        {
            var matches = workshops.Where(workshop => workshop.Name == name).Take(2).ToArray();
            return matches.Length == 1 && matches[0].Status is
                ProductionStageStatus.NotApplicable or ProductionStageStatus.Completed;
        }

        var preparationTrades = Workshop.ProductionTrades.Where(name => name != Workshop.PackingAndShipping).ToArray();
        var preparationReady = preparationTrades.All(AccountedFor);
        var passed = preparationReady && latestPreassemblyOutcome == ProductionMilestoneOutcome.Passed &&
            latestPreassemblyAt.HasValue && !workshops.Any(workshop =>
                preparationTrades.Contains(workshop.Name) && workshop.LastStatusChange > latestPreassemblyAt);
        return new ProductionReadiness(preparationReady, passed,
            preparationReady && AccountedFor(Workshop.PackingAndShipping), finalQualityCompleted);
    }
}
