namespace BrainrotBuddy.Api.Models;

public class ImportBatch
{
    public int Id { get; set; }
    public DateTime ImportedAtUtc { get; set; }
    public string FileName { get; set; } = "";
    public int EntryCount { get; set; }
    public ICollection<ReelView> ReelViews { get; set; } = new List<ReelView>();
}
