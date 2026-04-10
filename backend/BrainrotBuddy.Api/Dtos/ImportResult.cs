namespace BrainrotBuddy.Api.Dtos;

public record ImportResult(int Imported, int Skipped, DateRange? DateRange);

public record DateRange(DateTime From, DateTime To);
