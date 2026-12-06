using System.Text;
using ProjectNest.Infrastructure.Files;

namespace ProjectNest.Api.Tests;

public sealed class LocalStoredFileStorageTests
{
    [Fact]
    public async Task StoreAndOpenRead_UsesPrivateGeneratedStorageKey()
    {
        var rootPath = Path.Combine(
            Path.GetTempPath(),
            $"projectnest-file-test-{Guid.NewGuid():N}");
        var storage = new LocalStoredFileStorage(rootPath);
        var key = Guid.NewGuid().ToString("N");
        var expectedContent = Encoding.UTF8.GetBytes("survey document");

        try
        {
            await using var input = new MemoryStream(expectedContent);
            await storage.StoreAsync(key, input, CancellationToken.None);

            await using var output = await storage.OpenReadAsync(key, CancellationToken.None);
            using var actual = new MemoryStream();
            await output.CopyToAsync(actual);

            Assert.Equal(expectedContent, actual.ToArray());
            Assert.True(File.Exists(Path.Combine(rootPath, key)));
        }
        finally
        {
            if (Directory.Exists(rootPath))
            {
                Directory.Delete(rootPath, recursive: true);
            }
        }
    }

    [Fact]
    public async Task OpenRead_RejectsPathLikeStorageKeys()
    {
        var storage = new LocalStoredFileStorage(Path.GetTempPath());

        await Assert.ThrowsAsync<InvalidOperationException>(
            () => storage.OpenReadAsync("../outside", CancellationToken.None));
    }

    [Fact]
    public async Task Store_DoesNotDeleteAnExistingFileWhenKeyCollides()
    {
        var rootPath = Path.Combine(
            Path.GetTempPath(),
            $"projectnest-file-test-{Guid.NewGuid():N}");
        var storage = new LocalStoredFileStorage(rootPath);
        var key = Guid.NewGuid().ToString("N");
        var filePath = Path.Combine(rootPath, key);
        var expectedContent = Encoding.UTF8.GetBytes("existing content");
        Directory.CreateDirectory(rootPath);
        await File.WriteAllBytesAsync(filePath, expectedContent);

        try
        {
            await using var input = new MemoryStream(Encoding.UTF8.GetBytes("new content"));

            await Assert.ThrowsAsync<IOException>(() =>
                storage.StoreAsync(key, input, CancellationToken.None));

            Assert.Equal(expectedContent, await File.ReadAllBytesAsync(filePath));
        }
        finally
        {
            Directory.Delete(rootPath, recursive: true);
        }
    }
}
