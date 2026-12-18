namespace ProjectNest.Domain.Files;

public sealed class DirectoryFile
{
    private DirectoryFile() { }

    public DirectoryFile(Guid? brandId, Guid? mallId, StoredFile file)
    {
        if (brandId.HasValue == mallId.HasValue || brandId == Guid.Empty || mallId == Guid.Empty)
            throw new ArgumentException("A file must belong to one Brand or Mall.");
        BrandId = brandId;
        MallId = mallId;
        StoredFile = file;
        StoredFileId = file.Id;
    }

    public Guid? BrandId { get; private set; }
    public Guid? MallId { get; private set; }
    public Guid StoredFileId { get; private set; }
    public StoredFile StoredFile { get; private set; } = null!;
}
