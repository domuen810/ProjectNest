namespace ProjectNest.Infrastructure.Surveys;

public sealed class SurveyWorkOrderNumberCounter
{
    public Guid ProjectId { get; set; }
    public int LastIssuedNumber { get; set; }
}
