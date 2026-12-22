namespace ProjectNest.Domain.Production;

public class Workshop
{
    public const string PackingAndShipping = "Packing & Shipping";
    public static IReadOnlyList<string> ProductionTrades { get; } = Array.AsReadOnly(
        new[] { "Carpentry", "Painting", "Glass", "Metal", "Electrical", PackingAndShipping });

    public Guid Id { get; private set; }
    public string Name { get; private set; }
    public bool IsActive { get; private set; }

    public Workshop(string name)
    {
        Name = RequiredName(name);
        Id = Guid.NewGuid();
        IsActive = true;
    }

    public void Deactivate()
    {
        IsActive = false;
    }

    public void Reactivate()
    {
        IsActive = true;
    }

    private static string RequiredName(string? name)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new ArgumentException("Workshop name is required.", nameof(name));
        }

        var normalizedName = name.Trim();
        if (normalizedName != "Pre-assembly" && !ProductionTrades.Contains(normalizedName, StringComparer.Ordinal))
        {
            throw new ArgumentException("Workshop must be one of the predefined MVP trades.", nameof(name));
        }

        return normalizedName;
    }
}
