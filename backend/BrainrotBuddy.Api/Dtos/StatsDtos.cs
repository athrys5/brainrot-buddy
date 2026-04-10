namespace BrainrotBuddy.Api.Dtos;

public record SummaryDto(
    int Total,
    int Days,
    double AvgPerDay,
    long EstimatedSeconds,
    int BrainrotScore,
    BrainrotBreakdown Breakdown
);

public record BrainrotBreakdown(
    int Volume,           // 0–40
    int LateNight,        // 0–30
    int Binge,            // 0–30
    double LateNightShare, // 0–1, raw ratio of late-night views
    int LongestBingeReels  // raw longest session length
);

public record PerDayPoint(string Date, int Count);

public record HeatmapCell(int Dow, int Hour, int Count);

public record TopAuthor(string Author, int Count);
