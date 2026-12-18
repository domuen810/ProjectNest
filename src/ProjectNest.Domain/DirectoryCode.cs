namespace ProjectNest.Domain;

public static class DirectoryCode
{
    public static string Normalize(string code)
    {
        if (string.IsNullOrWhiteSpace(code))
            throw new ArgumentException("Code is required.", nameof(code));

        if (!code.Trim().All(char.IsAsciiLetterOrDigit))
            throw new ArgumentException("Use only English letters and digits for the code.", nameof(code));
        return code.Trim().ToUpperInvariant();
    }

    public static string Change(string current, string code, bool referenced)
    {
        var normalized = Normalize(code);
        if (referenced && current != normalized)
            throw new ArgumentException("A referenced code cannot be changed.", nameof(code));
        return normalized;
    }
}
