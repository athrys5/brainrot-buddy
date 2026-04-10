namespace BrainrotBuddy.Api.Dtos;

public record SummaryDto(
    int Total,
    int Days,
    double AvgPerDay,
    long EstimatedSeconds,
    int BrainrotScore
);

public record PerDayPoint(string Date, int Count);

public record HeatmapCell(int Dow, int Hour, int Count);

public record TopAuthor(string Author, int Count);
