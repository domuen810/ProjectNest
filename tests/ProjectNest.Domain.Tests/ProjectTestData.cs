using ProjectNest.Domain.Projects;

namespace ProjectNest.Domain.Tests;

internal static class ProjectTestData
{
    public static readonly Guid StoreId = Guid.Parse("10000000-0000-4000-8000-000000000001");
    public static readonly Guid CreatedByUserId = Guid.Parse("20000000-0000-4000-8000-000000000001");
    public static readonly Guid ChangedByUserId = Guid.Parse("30000000-0000-4000-8000-000000000001");
    public static readonly Guid FirstDesignerUserId = Guid.Parse("40000000-0000-4000-8000-000000000001");
    public static readonly Guid SecondDesignerUserId = Guid.Parse("50000000-0000-4000-8000-000000000001");

    public static Project Create(
        ProjectNature projectNature = ProjectNature.New,
        ProjectCategory projectCategory = ProjectCategory.IndependentBeautyRoom,
        CounterType? counterType = null,
        bool? hasIntegratedBeautyRoom = null,
        decimal brandPaymentPercentage = 50m,
        decimal mallPaymentPercentage = 50m,
        Guid? responsibleDesignerId = null,
        decimal? measuredArea = null)
    {
        return new Project(
            "PN-TEST-001",
            StoreId,
            projectNature,
            projectCategory,
            new DateOnly(2026, 1, 15),
            "Test Brand",
            "Test Mall",
            CreatedByUserId,
            brandPaymentPercentage,
            mallPaymentPercentage,
            counterType: counterType,
            hasIntegratedBeautyRoom: hasIntegratedBeautyRoom,
            hasExistingCounter: false,
            measuredArea: measuredArea,
            responsibleDesignerId: responsibleDesignerId);
    }
}
