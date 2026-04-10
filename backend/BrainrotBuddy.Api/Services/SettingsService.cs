using BrainrotBuddy.Api.Data;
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

    public async Task<TimeZoneInfo> GetTimezoneAsync()
    {
        var raw = await _db.Settings
            .Where(s => s.Key == TimezoneKey)
            .Select(s => s.Value)
            .FirstOrDefaultAsync();
        if (!string.IsNullOrWhiteSpace(raw))
        {
            try { return TimeZoneInfo.FindSystemTimeZoneById(raw); }
            catch (TimeZoneNotFoundException) { }
            catch (InvalidTimeZoneException) { }
        }
        return TimeZoneInfo.Local;
    }
}
