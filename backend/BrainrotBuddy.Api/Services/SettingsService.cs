using BrainrotBuddy.Api.Data;
using BrainrotBuddy.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BrainrotBuddy.Api.Services;

public class SettingsService
{
    public const int DefaultSecondsPerReel = 30;
    public const string SecondsPerReelKey = "secondsPerReel";
    public const string TimezoneKey = "timezone";

    private readonly AppDbContext _db;

    public SettingsService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<int> GetSecondsPerReelAsync()
    {
        var raw = await _db.Settings
            .Where(s => s.Key == SecondsPerReelKey)
            .Select(s => s.Value)
            .FirstOrDefaultAsync();
        return int.TryParse(raw, out var v) && v > 0 ? v : DefaultSecondsPerReel;
    }

    public async Task<string> GetTimezoneIdAsync()
    {
        var raw = await _db.Settings
            .Where(s => s.Key == TimezoneKey)
            .Select(s => s.Value)
            .FirstOrDefaultAsync();
        return string.IsNullOrWhiteSpace(raw) ? TimeZoneInfo.Local.Id : raw;
    }

    public async Task<TimeZoneInfo> GetTimezoneAsync()
    {
        var id = await GetTimezoneIdAsync();
        try { return TimeZoneInfo.FindSystemTimeZoneById(id); }
        catch (TimeZoneNotFoundException) { return TimeZoneInfo.Local; }
        catch (InvalidTimeZoneException) { return TimeZoneInfo.Local; }
    }

    public async Task SetSecondsPerReelAsync(int seconds)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(seconds);
        await UpsertAsync(SecondsPerReelKey, seconds.ToString());
    }

    public async Task SetTimezoneAsync(string tzId)
    {
        if (string.IsNullOrWhiteSpace(tzId))
            throw new ArgumentException("Timezone id required", nameof(tzId));
        // Validate: throws if invalid — caller converts to 400.
        _ = TimeZoneInfo.FindSystemTimeZoneById(tzId);
        await UpsertAsync(TimezoneKey, tzId);
    }

    private async Task UpsertAsync(string key, string value)
    {
        var existing = await _db.Settings.FirstOrDefaultAsync(s => s.Key == key);
        if (existing is null)
        {
            _db.Settings.Add(new Setting { Key = key, Value = value });
        }
        else
        {
            existing.Value = value;
        }
        await _db.SaveChangesAsync();
    }
}
