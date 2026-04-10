using Microsoft.EntityFrameworkCore;
using BrainrotBuddy.Api.Models;

namespace BrainrotBuddy.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<ReelView> ReelViews => Set<ReelView>();
    public DbSet<ImportBatch> ImportBatches => Set<ImportBatch>();
    public DbSet<Setting> Settings => Set<Setting>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<ReelView>(e =>
        {
            e.HasKey(x => x.Id);
            e.Property(x => x.Source).IsRequired();
            e.HasIndex(x => x.WatchedAtUtc);
            e.HasIndex(x => x.Author);
            e.HasIndex(x => new { x.WatchedAtUtc, x.Author, x.Source }).IsUnique();
            e.HasOne(x => x.ImportBatch)
                .WithMany(b => b.ReelViews)
                .HasForeignKey(x => x.ImportBatchId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ImportBatch>(e =>
        {
            e.HasKey(x => x.Id);
            e.Property(x => x.FileName).IsRequired();
        });

        modelBuilder.Entity<Setting>(e =>
        {
            e.HasKey(x => x.Key);
            e.Property(x => x.Value).IsRequired();
        });
    }
}
