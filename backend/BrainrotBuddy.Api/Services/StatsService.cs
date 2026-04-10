using BrainrotBuddy.Api.Data;
using BrainrotBuddy.Api.Dtos;
using Microsoft.EntityFrameworkCore;

namespace BrainrotBuddy.Api.Services;

public class StatsService
{
    private readonly AppDbContext _db;
    private readonly SettingsService _settings;

    public StatsService(AppDbContext db, SettingsService settings)
    {
        _db = db;
        _settings = settings;
    }

    private record Window(DateTime? FromUtc, DateTime? ToUtc);

    private static Window ResolveWindow(DateOnly? from, DateOnly? to, TimeZoneInfo tz)
    {
        DateTime? fromUtc = null;
        DateTime? toUtc = null;

        if (from.HasValue)
        {
            var localStart = from.Value.ToDateTime(TimeOnly.MinValue);
            fromUtc = TimeZoneInfo.ConvertTimeToUtc(localStart, tz);
        }
        if (to.HasValue)
        {
            // Inclusive end-of-day in local tz
            var localEnd = to.Value.ToDateTime(new TimeOnly(23, 59, 59, 999));
            toUtc = TimeZoneInfo.ConvertTimeToUtc(localEnd, tz);
        }
        return new Window(fromUtc, toUtc);
    }

    private async Task<List<DateTime>> LoadTimestampsAsync(DateOnly? from, DateOnly? to, TimeZoneInfo tz)
    {
        var window = ResolveWindow(from, to, tz);
        var q = _db.ReelViews.AsQueryable();
        if (window.FromUtc.HasValue) q = q.Where(v => v.WatchedAtUtc >= window.FromUtc);
        if (window.ToUtc.HasValue) q = q.Where(v => v.WatchedAtUtc <= window.ToUtc);
        return await q.Select(v => v.WatchedAtUtc).ToListAsync();
    }

    public async Task<SummaryDto> SummaryAsync(DateOnly? from, DateOnly? to)
    {
        var tz = await _settings.GetTimezoneAsync();
        var secondsPerReel = await _settings.GetSecondsPerReelAsync();
        var rows = await LoadTimestampsAsync(from, to, tz);

        if (rows.Count == 0)
            return new SummaryDto(0, 0, 0, 0, 0);

        var localDays = rows
            .Select(utc => TimeZoneInfo.ConvertTimeFromUtc(utc, tz).Date)
            .Distinct()
            .Count();

        var total = rows.Count;
        var avg = localDays == 0 ? 0 : Math.Round((double)total / localDays, 2);
        var estSeconds = (long)total * secondsPerReel;

        return new SummaryDto(total, localDays, avg, estSeconds, 0);
    }

    public async Task<List<PerDayPoint>> PerDayAsync(DateOnly? from, DateOnly? to)
    {
        var tz = await _settings.GetTimezoneAsync();
        var rows = await LoadTimestampsAsync(from, to, tz);

        return rows
            .GroupBy(utc => DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(utc, tz)))
            .OrderBy(g => g.Key)
            .Select(g => new PerDayPoint(g.Key.ToString("yyyy-MM-dd"), g.Count()))
            .ToList();
    }

    public async Task<List<HeatmapCell>> HeatmapAsync(DateOnly? from, DateOnly? to)
    {
        var tz = await _settings.GetTimezoneAsync();
        var rows = await LoadTimestampsAsync(from, to, tz);

        return rows
            .Select(utc => TimeZoneInfo.ConvertTimeFromUtc(utc, tz))
            .GroupBy(local => new { Dow = (int)local.DayOfWeek, local.Hour })
            .Select(g => new HeatmapCell(g.Key.Dow, g.Key.Hour, g.Count()))
            .OrderBy(c => c.Dow).ThenBy(c => c.Hour)
            .ToList();
    }

    public async Task<List<TopAuthor>> TopAuthorsAsync(int limit, DateOnly? from, DateOnly? to)
    {
        var tz = await _settings.GetTimezoneAsync();
        var window = ResolveWindow(from, to, tz);

        var q = _db.ReelViews.Where(v => v.Author != null);
        if (window.FromUtc.HasValue) q = q.Where(v => v.WatchedAtUtc >= window.FromUtc);
        if (window.ToUtc.HasValue) q = q.Where(v => v.WatchedAtUtc <= window.ToUtc);

        var rows = await q
            .GroupBy(v => v.Author!)
            .Select(g => new { Author = g.Key, Count = g.Count() })
            .OrderByDescending(x => x.Count)
            .Take(limit)
            .ToListAsync();

        return rows.Select(r => new TopAuthor(r.Author, r.Count)).ToList();
    }
}
