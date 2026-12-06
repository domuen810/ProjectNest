using ProjectNest.Application.Files;

namespace ProjectNest.Infrastructure.Files;

public sealed class LocalStoredFileStorage : IStoredFileStorage
{
    private readonly string rootPath;

    public LocalStoredFileStorage(string rootPath)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(rootPath);
        this.rootPath = Path.GetFullPath(rootPath);
    }

    public async Task StoreAsync(
        string storageKey,
        Stream content,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(content);
        var path = GetPath(storageKey);
        Directory.CreateDirectory(rootPath);
        var created = false;

        try
        {
            await using var destination = new FileStream(
                path,
                FileMode.CreateNew,
                FileAccess.Write,
                FileShare.None,
                bufferSize: 81920,
                FileOptions.Asynchronous | FileOptions.SequentialScan);
            created = true;
            await content.CopyToAsync(destination, cancellationToken);
        }
        catch (Exception writeException)
        {
            if (!created)
            {
                throw;
            }

            try
            {
                File.Delete(path);
            }
            catch (Exception cleanupException)
            {
                throw new AggregateException(
                    "The stored file could not be written or cleaned up.",
                    writeException,
                    cleanupException);
            }

            throw;
        }
    }

    public Task<Stream> OpenReadAsync(
        string storageKey,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        Stream content = new FileStream(
            GetPath(storageKey),
            FileMode.Open,
            FileAccess.Read,
            FileShare.Read,
            bufferSize: 81920,
            FileOptions.Asynchronous | FileOptions.SequentialScan);
        return Task.FromResult(content);
    }

    public Task DeleteAsync(string storageKey, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        File.Delete(GetPath(storageKey));
        return Task.CompletedTask;
    }

    private string GetPath(string storageKey)
    {
        if (!Guid.TryParseExact(storageKey, "N", out _))
        {
            throw new InvalidOperationException("The stored file has an invalid storage key.");
        }

        return Path.Combine(rootPath, storageKey);
    }
}
