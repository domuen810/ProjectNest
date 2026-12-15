using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectNest.Domain.Brands;
using ProjectNest.Domain.Files;
using ProjectNest.Domain.Malls;

namespace ProjectNest.Infrastructure.Persistence.Configurations;

public sealed class DirectoryFileConfiguration : IEntityTypeConfiguration<DirectoryFile>
{
    public void Configure(EntityTypeBuilder<DirectoryFile> builder)
    {
        builder.ToTable("DirectoryFiles", table => table.HasCheckConstraint(
            "CK_DirectoryFiles_OneOwner", "num_nonnulls(\"BrandId\", \"MallId\") = 1"));
        builder.HasKey(f => f.StoredFileId);
        builder.HasOne(f => f.StoredFile).WithOne().HasForeignKey<DirectoryFile>(f => f.StoredFileId)
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Brand>().WithMany().HasForeignKey(f => f.BrandId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Mall>().WithMany().HasForeignKey(f => f.MallId).OnDelete(DeleteBehavior.Restrict);
    }
}
