using System.IO.Compression;
using BrainrotBuddy.Api.Data;
using BrainrotBuddy.Api.Dtos;
using BrainrotBuddy.Api.Models;
using BrainrotBuddy.Api.Services;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

var dataDir = Path.Combine(AppContext.BaseDirectory, "data");
Directory.CreateDirectory(dataDir);
var dbPath = Path.Combine(dataDir, "brainrot.db");

builder.Services.AddDbContext<AppDbContext>(opt =>
    opt.UseSqlite($"Data Source={dbPath}"));

builder.Services.AddScoped<InstagramImporter>();
builder.Services.AddScoped<SettingsService>();
builder.Services.AddScoped<StatsService>();

const long MaxUploadBytes = 500L * 1024 * 1024; // 500 MB

builder.Services.Configure<FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = MaxUploadBytes;
});

builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = MaxUploadBytes;
});

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.WithOrigins("http://localhost:5173")
              .AllowAnyHeader()
              .AllowAnyMethod());
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.EnsureCreated();
}

app.UseCors();

var api = app.MapGroup("/api");

api.MapGet("/ping", () => new { message = "pong", time = DateTime.UtcNow });

api.MapGet("/stats/summary", async (DateOnly? from, DateOnly? to, StatsService stats) =>
    Results.Ok(await stats.SummaryAsync(from, to)));

api.MapGet("/stats/per-day", async (DateOnly? from, DateOnly? to, StatsService stats) =>
    Results.Ok(await stats.PerDayAsync(from, to)));

api.MapGet("/stats/heatmap", async (DateOnly? from, DateOnly? to, StatsService stats) =>
    Results.Ok(await stats.HeatmapAsync(from, to)));

api.MapGet("/stats/top-authors", async (int? limit, DateOnly? from, DateOnly? to, StatsService stats) =>
    Results.Ok(await stats.TopAuthorsAsync(limit ?? 10, from, to)));

api.MapGet("/settings", async (SettingsService settings) =>
{
    var seconds = await settings.GetSecondsPerReelAsync();
    var tz = await settings.GetTimezoneIdAsync();
    return Results.Ok(new SettingsDto(seconds, tz));
});

api.MapPut("/settings", async (SettingsUpdate body, SettingsService settings) =>
{
    try
    {
        if (body.SecondsPerReel.HasValue)
            await settings.SetSecondsPerReelAsync(body.SecondsPerReel.Value);
        if (!string.IsNullOrWhiteSpace(body.Timezone))
            await settings.SetTimezoneAsync(body.Timezone);
    }
    catch (ArgumentOutOfRangeException)
    {
        return Results.BadRequest(new { error = "secondsPerReel must be > 0" });
    }
    catch (TimeZoneNotFoundException)
    {
        return Results.BadRequest(new { error = $"Unknown timezone: {body.Timezone}" });
    }
    catch (InvalidTimeZoneException)
    {
        return Results.BadRequest(new { error = $"Invalid timezone: {body.Timezone}" });
    }

    var seconds = await settings.GetSecondsPerReelAsync();
    var tz = await settings.GetTimezoneIdAsync();
    return Results.Ok(new SettingsDto(seconds, tz));
});

api.MapDelete("/data", async (AppDbContext db) =>
{
    var count = await db.ReelViews.CountAsync();
    await db.ReelViews.ExecuteDeleteAsync();
    await db.ImportBatches.ExecuteDeleteAsync();
    return Results.Ok(new WipeResult(count));
});

api.MapPost("/import", async (HttpRequest request, AppDbContext db, InstagramImporter importer) =>
{
    if (!request.HasFormContentType)
        return Results.BadRequest(new { error = "Expected multipart/form-data" });

    var form = await request.ReadFormAsync();
    var file = form.Files["file"];
    if (file is null || file.Length == 0)
        return Results.BadRequest(new { error = "No file uploaded" });

    var tempRoot = Path.Combine(Path.GetTempPath(), "brainrot-" + Guid.NewGuid().ToString("N"));
    Directory.CreateDirectory(tempRoot);
    var extractDir = Path.Combine(tempRoot, "extract");
    var zipPath = Path.Combine(tempRoot, "upload.zip");

    try
    {
        await using (var fs = File.Create(zipPath))
        {
            await file.CopyToAsync(fs);
        }

        try
        {
            ZipFile.ExtractToDirectory(zipPath, extractDir);
        }
        catch (InvalidDataException)
        {
            return Results.BadRequest(new { error = "Not a valid ZIP file" });
        }

        var parsed = importer.Parse(extractDir);
        if (parsed.Count == 0)
            return Results.Ok(new ImportResult(0, 0, null));

        // Load existing keys once into a HashSet for O(1) dedupe lookup.
        var existingRaw = await db.ReelViews
            .Select(v => new { v.WatchedAtUtc, v.Author, v.Source })
            .ToListAsync();
        var existing = new HashSet<(DateTime, string?, string)>(
            existingRaw.Select(k => (k.WatchedAtUtc, k.Author, k.Source)));

        var batch = new ImportBatch
        {
            FileName = file.FileName,
            ImportedAtUtc = DateTime.UtcNow,
            EntryCount = 0,
        };
        db.ImportBatches.Add(batch);

        var seenInBatch = new HashSet<(DateTime, string?, string)>();
        var toInsert = new List<ReelView>();
        int skipped = 0;

        foreach (var view in parsed)
        {
            var key = (view.WatchedAtUtc, view.Author, view.Source);
            if (existing.Contains(key) || !seenInBatch.Add(key))
            {
                skipped++;
                continue;
            }
            view.ImportBatch = batch;
            toInsert.Add(view);
        }

        batch.EntryCount = toInsert.Count;
        await db.ReelViews.AddRangeAsync(toInsert);
        await db.SaveChangesAsync();

        DateRange? range = null;
        if (toInsert.Count > 0)
        {
            var from = toInsert.Min(v => v.WatchedAtUtc);
            var to = toInsert.Max(v => v.WatchedAtUtc);
            range = new DateRange(from, to);
        }

        return Results.Ok(new ImportResult(toInsert.Count, skipped, range));
    }
    finally
    {
        try { if (Directory.Exists(tempRoot)) Directory.Delete(tempRoot, recursive: true); }
        catch { /* best effort */ }
    }
});

if (!app.Environment.IsDevelopment())
{
    app.UseDefaultFiles();
    app.UseStaticFiles();
    app.MapFallbackToFile("index.html");
}

app.Run();
