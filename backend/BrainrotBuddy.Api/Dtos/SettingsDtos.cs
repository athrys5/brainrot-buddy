namespace BrainrotBuddy.Api.Dtos;

public record SettingsDto(int SecondsPerReel, string Timezone);

public record SettingsUpdate(int? SecondsPerReel, string? Timezone);

public record WipeResult(int Deleted);
