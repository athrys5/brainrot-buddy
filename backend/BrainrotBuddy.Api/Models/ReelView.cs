namespace BrainrotBuddy.Api.Models;

public class ReelView
{
    public int Id { get; set; }
    public DateTime WatchedAtUtc { get; set; }
    public string? Author { get; set; }
    public string Source { get; set; } = "reels";
    public int ImportBatchId { get; set; }
    public ImportBatch? ImportBatch { get; set; }
}
