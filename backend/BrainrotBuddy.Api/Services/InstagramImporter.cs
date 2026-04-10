using System.Text.Json;
using BrainrotBuddy.Api.Models;

namespace BrainrotBuddy.Api.Services;

public class InstagramImporter
{
    private static readonly Dictionary<string, string> SourceByFilename = new(StringComparer.OrdinalIgnoreCase)
    {
        ["posts_viewed.json"] = "posts",
        ["videos_watched.json"] = "reels",
        ["suggested_accounts_viewed.json"] = "suggested",
    };

    public List<ReelView> Parse(string rootDir)
    {
        var results = new List<ReelView>();

        foreach (var file in Directory.EnumerateFiles(rootDir, "*.json", SearchOption.AllDirectories))
        {
            var name = Path.GetFileName(file);
            if (!SourceByFilename.TryGetValue(name, out var source)) continue;
            ParseFile(file, source, results);
        }

        return results;
    }

    private static void ParseFile(string path, string source, List<ReelView> sink)
    {
        using var stream = File.OpenRead(path);
        using var doc = JsonDocument.Parse(stream);
        var root = doc.RootElement;

        // Instagram wraps entries in a top-level object whose single array
        // has a version-specific name (e.g. "impressions_history_posts_seen").
        // Find the first array property and walk it.
        var entries = FindEntriesArray(root);
        if (entries.ValueKind != JsonValueKind.Array) return;

        foreach (var entry in entries.EnumerateArray())
        {
            if (!entry.TryGetProperty("string_map_data", out var smd)) continue;

            var author = ReadAuthor(smd);
            var unix = ReadTimestamp(smd);
            if (unix is null) continue;

            sink.Add(new ReelView
            {
                WatchedAtUtc = DateTimeOffset.FromUnixTimeSeconds(unix.Value).UtcDateTime,
                Author = author,
                Source = source,
            });
        }
    }

    private static JsonElement FindEntriesArray(JsonElement root)
    {
        if (root.ValueKind == JsonValueKind.Array) return root;
        if (root.ValueKind != JsonValueKind.Object) return default;

        foreach (var prop in root.EnumerateObject())
        {
            if (prop.Value.ValueKind == JsonValueKind.Array) return prop.Value;
        }
        return default;
    }

    private static string? ReadAuthor(JsonElement smd)
    {
        if (!smd.TryGetProperty("Author", out var authorProp)) return null;
        if (!authorProp.TryGetProperty("value", out var val)) return null;
        return val.ValueKind == JsonValueKind.String ? val.GetString() : null;
    }

    private static long? ReadTimestamp(JsonElement smd)
    {
        if (!smd.TryGetProperty("Time", out var timeProp)) return null;

        if (timeProp.TryGetProperty("timestamp", out var ts) && ts.ValueKind == JsonValueKind.Number)
            return ts.GetInt64();

        if (timeProp.TryGetProperty("value", out var tv))
        {
            if (tv.ValueKind == JsonValueKind.Number) return tv.GetInt64();
            if (tv.ValueKind == JsonValueKind.String && long.TryParse(tv.GetString(), out var parsed)) return parsed;
        }
        return null;
    }
}
