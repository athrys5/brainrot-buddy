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

        var emptyBreakdown = new BrainrotBreakdown(0, 0, 0, 0, 0);
        if (rows.Count == 0)
            return new SummaryDto(0, 0, 0, 0, 0, emptyBreakdown);

        var localTimestamps = rows
            .Select(utc => TimeZoneInfo.ConvertTimeFromUtc(utc, tz))
            .ToList();

        var localDays = localTimestamps.Select(t => t.Date).Distinct().Count();
        var total = rows.Count;
        var avg = localDays == 0 ? 0 : Math.Round((double)total / localDays, 2);
        var estSeconds = (long)total * secondsPerReel;

        var (score, breakdown) = ComputeBrainrotScore(localTimestamps, localDays);

        return new SummaryDto(total, localDays, avg, estSeconds, score, breakdown);
    }

    // Brainrot Score formula (v1, spec §6 F2):
    //   40% normalized daily volume (soft cap 100 reels/day)
    //   30% share of views in 23:00–03:00 local time
    //   30% longest binge session (soft cap 50 consecutive reels)
    private static (int score, BrainrotBreakdown breakdown) ComputeBrainrotScore(
        List<DateTime> localTimestamps, int distinctDays)
    {
        if (localTimestamps.Count == 0 || distinctDays == 0)
            return (0, new BrainrotBreakdown(0, 0, 0, 0, 0));

        double avgPerDay = (double)localTimestamps.Count / distinctDays;
        int volume = (int)Math.Round(Math.Min(avgPerDay / 100.0, 1.0) * 40);

        int lateCount = localTimestamps.Count(t => t.Hour >= 23 || t.Hour < 3);
        double lateShare = (double)lateCount / localTimestamps.Count;
        int lateNight = (int)Math.Round(lateShare * 30);

        int longest = LongestBingeSession(localTimestamps);
        int binge = (int)Math.Round(Math.Min(longest / 50.0, 1.0) * 30);

        int total = Math.Clamp(volume + lateNight + binge, 0, 100);
        return (total, new BrainrotBreakdown(volume, lateNight, binge, lateShare, longest));
    }

    // A binge session = consecutive views with gaps < 5 minutes.
    private static int LongestBingeSession(List<DateTime> timestamps)
    {
        if (timestamps.Count == 0) return 0;

        var sorted = timestamps.OrderBy(t => t).ToList();
        int longest = 1;
        int current = 1;
        for (int i = 1; i < sorted.Count; i++)
        {
            if ((sorted[i] - sorted[i - 1]).TotalMinutes < 5)
            {
                current++;
                if (current > longest) longest = current;
            }
            else
            {
                current = 1;
            }
        }
        return longest;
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
