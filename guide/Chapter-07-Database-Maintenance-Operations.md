# Chapter 7: Database Maintenance Operations

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 7.1 VACUUM

PostgreSQL uses **MVCC** (Multi-Version Concurrency Control), which creates new tuple versions on UPDATE/DELETE rather than modifying tuples in-place. Dead tuples accumulate and must be cleaned up by **VACUUM**.

### Why VACUUM Is Necessary

```
Before UPDATE:
┌──────────────────────────┐
│ Tuple (id=1, name='John')│  ← Live tuple (xmin=100, xmax=0)
└──────────────────────────┘

After UPDATE name='Jane':
┌──────────────────────────┐
│ Tuple (id=1, name='John')│  ← DEAD tuple (xmin=100, xmax=200)
├──────────────────────────┤
│ Tuple (id=1, name='Jane')│  ← Live tuple (xmin=200, xmax=0)
└──────────────────────────┘

After VACUUM:
┌──────────────────────────┐
│      (free space)        │  ← Space reclaimed, available for reuse
├──────────────────────────┤
│ Tuple (id=1, name='Jane')│  ← Live tuple
└──────────────────────────┘
```

### VACUUM Operations

```sql
-- Basic VACUUM (marks dead tuples as reusable, does NOT shrink table)
VACUUM employees;

-- VACUUM with verbose output
VACUUM VERBOSE employees;

-- VACUUM specific columns (for statistics update)
VACUUM (VERBOSE) employees;

-- VACUUM entire database
VACUUM;

-- VACUUM with parallelism (PG 13+)
VACUUM (PARALLEL 4) employees;

-- VACUUM and skip locked tables
VACUUM (SKIP_LOCKED) employees;

-- Check when VACUUM last ran
SELECT
    schemaname,
    relname,
    last_vacuum,
    last_autovacuum,
    vacuum_count,
    autovacuum_count,
    n_dead_tup,
    n_live_tup,
    ROUND(100.0 * n_dead_tup / NULLIF(n_live_tup + n_dead_tup, 0), 2) AS dead_pct
FROM pg_stat_user_tables
ORDER BY n_dead_tup DESC;
```

> **💡 Oracle DBA Tip:** Oracle doesn't need VACUUM because it uses undo segments. When Oracle updates a row, the old version goes to an undo segment and is automatically cleaned up. PostgreSQL stores old and new versions in the same table, requiring VACUUM to clean up dead tuples.

---

## 7.2 ANALYZE

ANALYZE collects **statistics** about table data distribution for the query planner.

```sql
-- Analyze a specific table
ANALYZE employees;

-- Analyze specific columns
ANALYZE employees(salary, department_id);

-- Analyze entire database
ANALYZE;

-- Verbose output
ANALYZE VERBOSE employees;

-- Check statistics
SELECT
    attname,
    null_frac,
    n_distinct,
    most_common_vals,
    most_common_freqs,
    correlation
FROM pg_stats
WHERE tablename = 'employees'
AND attname = 'salary';

-- Adjust statistics target for specific columns (more buckets = better plans)
ALTER TABLE employees ALTER COLUMN salary SET STATISTICS 1000;
-- Default is 100; max is 10000
ANALYZE employees(salary);

-- Global default
ALTER SYSTEM SET default_statistics_target = 200;
```

---

## 7.3 VACUUM FULL

VACUUM FULL rewrites the entire table, compacting it and returning free space to the OS. It acquires an **exclusive lock** (AccessExclusiveLock — blocks all reads and writes).

```sql
-- VACUUM FULL — rewrites the entire table (BLOCKS ALL ACCESS)
VACUUM FULL employees;

-- VACUUM FULL with verbose
VACUUM FULL VERBOSE employees;
```

### VACUUM vs VACUUM FULL

| Feature | VACUUM | VACUUM FULL |
|---------|--------|-------------|
| Lock | ShareUpdateExclusiveLock (no blocking) | AccessExclusiveLock (**blocks everything**) |
| Space Reclamation | Marks dead space for reuse (table doesn't shrink) | Rewrites table on disk (table shrinks) |
| Speed | Fast | Slow (rewrites entire table) |
| Disk Space | No extra space needed | Needs extra disk space for rewrite |
| Production Safety | ✅ Safe to run in production | ⚠️ **Causes downtime** — use `pg_repack` instead |

> **⚠️ Warning:** Avoid `VACUUM FULL` in production during business hours. Use `pg_repack` for zero-downtime table compaction.

---

## 7.4 REINDEX

Rebuilds indexes to fix bloat or corruption:

```sql
-- Reindex a specific index
REINDEX INDEX idx_emp_salary;

-- Reindex all indexes on a table
REINDEX TABLE employees;

-- Reindex an entire schema
REINDEX SCHEMA public;

-- Reindex entire database
REINDEX DATABASE production_db;

-- Reindex system catalogs
REINDEX SYSTEM production_db;
```

---

## 7.5 REINDEX CONCURRENTLY

PostgreSQL 12+ supports `REINDEX CONCURRENTLY`, which rebuilds indexes **without locking the table** for writes:

```sql
-- Reindex concurrently (no write lock!)
REINDEX INDEX CONCURRENTLY idx_emp_salary;

-- Reindex table concurrently
REINDEX TABLE CONCURRENTLY employees;

-- Reindex entire database concurrently
REINDEX DATABASE CONCURRENTLY production_db;
```

### REINDEX vs REINDEX CONCURRENTLY

| Feature | REINDEX | REINDEX CONCURRENTLY |
|---------|---------|---------------------|
| Lock | AccessExclusiveLock | ShareUpdateExclusiveLock (concurrent reads/writes OK) |
| Speed | Faster | Slower (needs 2 passes) |
| Disk Space | Builds in-place | Needs extra space for new index |
| Production | ⚠️ Blocks writes | ✅ Safe for production |
| Table | One transaction | Two-pass build |

---

## 7.6 Autovacuum Mechanism

Autovacuum is a background subsystem that automatically runs VACUUM and ANALYZE on tables when needed.

### How Autovacuum Decides to Run

```
Autovacuum triggers when:

Dead tuples > autovacuum_vacuum_threshold + 
              (autovacuum_vacuum_scale_factor × number_of_live_tuples)

Default: Dead tuples > 50 + (0.2 × live_tuples)

For a 1,000,000 row table:
  Triggers when dead tuples > 50 + (0.2 × 1,000,000) = 200,050

For ANALYZE:
  Modified tuples > autovacuum_analyze_threshold + 
                    (autovacuum_analyze_scale_factor × live_tuples)
  
  Default: Modified > 50 + (0.1 × live_tuples)
```

### Autovacuum Configuration

```ini
# postgresql.conf — Autovacuum Settings
autovacuum = on                              # Enable autovacuum
autovacuum_max_workers = 3                   # Max concurrent autovacuum workers
autovacuum_naptime = '1min'                  # Time between autovacuum runs

# Thresholds
autovacuum_vacuum_threshold = 50             # Min dead tuples before vacuum
autovacuum_vacuum_scale_factor = 0.2         # Fraction of table size
autovacuum_analyze_threshold = 50            # Min changed tuples before analyze
autovacuum_analyze_scale_factor = 0.1        # Fraction of table size

# Cost-based throttling (prevents autovacuum from consuming too much I/O)
autovacuum_vacuum_cost_delay = '2ms'         # Pause after cost limit reached
autovacuum_vacuum_cost_limit = 200           # Combined cost limit
vacuum_cost_page_hit = 1                     # Cost of reading page from cache
vacuum_cost_page_miss = 2                    # Cost of reading page from disk
vacuum_cost_page_dirty = 20                  # Cost of dirtying a page
```

### Per-Table Autovacuum Configuration

For high-churn tables, tune autovacuum per-table:

```sql
-- Very active table: vacuum more aggressively
ALTER TABLE high_churn_table SET (
    autovacuum_vacuum_scale_factor = 0.01,     -- 1% instead of 20%
    autovacuum_vacuum_threshold = 100,
    autovacuum_analyze_scale_factor = 0.005,
    autovacuum_vacuum_cost_delay = '0ms',       -- No throttling
    autovacuum_vacuum_cost_limit = 1000
);

-- Check table-specific settings
SELECT
    relname,
    reloptions
FROM pg_class
WHERE relname = 'high_churn_table';
```

### Monitoring Autovacuum

```sql
-- Check autovacuum activity
SELECT
    schemaname,
    relname,
    last_autovacuum,
    last_autoanalyze,
    autovacuum_count,
    autoanalyze_count,
    n_dead_tup,
    n_live_tup
FROM pg_stat_user_tables
ORDER BY n_dead_tup DESC;

-- See currently running autovacuum workers
SELECT
    pid,
    query,
    NOW() - query_start AS duration
FROM pg_stat_activity
WHERE query LIKE 'autovacuum%';

-- Tables that need vacuuming but autovacuum hasn't reached
SELECT
    schemaname || '.' || relname AS table_name,
    n_dead_tup,
    n_live_tup,
    last_autovacuum,
    last_autoanalyze
FROM pg_stat_user_tables
WHERE n_dead_tup > 10000
ORDER BY n_dead_tup DESC;
```

---

## 7.7 Table Bloat and Index Bloat

### Understanding Bloat

```
Normal Table:
┌──────────────────────────────────────┐
│ [Live][Live][Live][Live][Live][Live] │  ← 100% usable
└──────────────────────────────────────┘

Bloated Table (after many updates/deletes without VACUUM):
┌──────────────────────────────────────┐
│ [Dead][Live][Dead][Dead][Live][Dead] │  ← Only 33% usable!
│ [Live][Dead][Dead][Live][Dead][Live] │
│ [Dead][Dead][Dead][Dead][Dead][Dead] │  ← Entire page of dead tuples
└──────────────────────────────────────┘
```

### Detecting Table Bloat

```sql
-- Simple bloat estimation
SELECT
    schemaname || '.' || relname AS table_name,
    pg_size_pretty(pg_total_relation_size(relid)) AS total_size,
    pg_size_pretty(pg_table_size(relid)) AS table_size,
    n_live_tup AS live_tuples,
    n_dead_tup AS dead_tuples,
    CASE WHEN n_live_tup > 0
        THEN ROUND(100.0 * n_dead_tup / (n_live_tup + n_dead_tup), 2)
        ELSE 0
    END AS dead_pct
FROM pg_stat_user_tables
ORDER BY n_dead_tup DESC
LIMIT 20;

-- More detailed bloat estimation using pgstattuple extension
CREATE EXTENSION IF NOT EXISTS pgstattuple;

SELECT
    table_len AS total_bytes,
    tuple_count AS live_tuples,
    dead_tuple_count AS dead_tuples,
    ROUND(100.0 * dead_tuple_len / NULLIF(table_len, 0), 2) AS dead_pct,
    ROUND(100.0 * free_space / NULLIF(table_len, 0), 2) AS free_pct
FROM pgstattuple('employees');
```

### Detecting Index Bloat

```sql
-- Index bloat using pgstatindex
SELECT
    indexrelname,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size,
    idx_scan AS scans,
    idx_tup_read AS tuples_read
FROM pg_stat_user_indexes
WHERE relname = 'employees'
ORDER BY pg_relation_size(indexrelid) DESC;

-- Detailed index bloat using pgstattuple
SELECT * FROM pgstatindex('idx_emp_salary');
```

---

## 7.8 Using External Tools: pg_repack

`pg_repack` is a PostgreSQL extension that performs table and index reorganization **without exclusive locks** — unlike VACUUM FULL.

### Installing pg_repack

```bash
# RHEL/Rocky Linux
sudo dnf install pg_repack_17

# Debian/Ubuntu
sudo apt-get install postgresql-17-repack

# Create extension in database
psql -d mydb -c "CREATE EXTENSION pg_repack;"
```

### Using pg_repack

```bash
# Repack a single table (no downtime!)
pg_repack -d production_db -t employees

# Repack with parallelism
pg_repack -d production_db -t employees -j 4

# Repack only indexes of a table
pg_repack -d production_db -t employees --only-indexes

# Repack a specific index
pg_repack -d production_db -i idx_emp_salary

# Repack entire database
pg_repack -d production_db

# Dry run
pg_repack -d production_db -t employees --dry-run

# Show progress
pg_repack -d production_db -t employees --echo
```

### pg_repack vs VACUUM FULL

| Feature | VACUUM FULL | pg_repack |
|---------|-------------|-----------|
| Locks | AccessExclusiveLock (blocks everything) | Minimal locks (concurrent access OK) |
| Downtime | ✅ YES | ❌ NO |
| Disk Space | Needs 2× table size | Needs 2× table size |
| Speed | Moderate | Moderate |
| Indexes | Rebuilt | Rebuilt |
| Production Safety | ⚠️ Use during maintenance window | ✅ Safe in production |

---

## 7.9 Maintenance Schedule Best Practices

### Recommended Maintenance Schedule

| Task | Frequency | Command | Notes |
|------|-----------|---------|-------|
| Autovacuum | Continuous (automatic) | Configured in postgresql.conf | Monitor, don't disable |
| Manual VACUUM VERBOSE | Weekly | `VACUUM VERBOSE tablename;` | For high-churn tables |
| ANALYZE | After bulk loads | `ANALYZE tablename;` | Update statistics |
| REINDEX CONCURRENTLY | Monthly | `REINDEX TABLE CONCURRENTLY tablename;` | For bloated indexes |
| pg_repack | As needed | `pg_repack -d dbname -t tablename` | When bloat > 20% |
| Check bloat | Weekly | Bloat query above | Monitor table/index sizes |

### Automated Maintenance Script

```bash
#!/bin/bash
# Daily PostgreSQL Maintenance Script
# Run via cron: 0 2 * * * /scripts/pg_maintenance.sh

export PGHOST=localhost
export PGPORT=5432
export PGUSER=postgres
export PGDATABASE=production_db

LOG_DIR="/var/log/postgresql/maintenance"
LOG_FILE="$LOG_DIR/maintenance_$(date +%Y%m%d).log"
mkdir -p "$LOG_DIR"

echo "=== PostgreSQL Maintenance Started: $(date) ===" >> "$LOG_FILE"

# 1. Check for bloated tables
echo "--- Checking Table Bloat ---" >> "$LOG_FILE"
psql -c "
SELECT schemaname || '.' || relname AS table_name,
       n_dead_tup, n_live_tup,
       ROUND(100.0 * n_dead_tup / NULLIF(n_live_tup + n_dead_tup, 0), 2) AS dead_pct
FROM pg_stat_user_tables
WHERE n_dead_tup > 10000
ORDER BY n_dead_tup DESC;" >> "$LOG_FILE" 2>&1

# 2. VACUUM ANALYZE on high-churn tables
echo "--- Running VACUUM ANALYZE ---" >> "$LOG_FILE"
psql -c "VACUUM (VERBOSE, ANALYZE) employees;" >> "$LOG_FILE" 2>&1
psql -c "VACUUM (VERBOSE, ANALYZE) orders;" >> "$LOG_FILE" 2>&1

# 3. Check for unused indexes
echo "--- Unused Indexes ---" >> "$LOG_FILE"
psql -c "
SELECT indexrelname, idx_scan, pg_size_pretty(pg_relation_size(indexrelid))
FROM pg_stat_user_indexes
WHERE idx_scan = 0 AND indexrelname NOT LIKE '%_pkey'
ORDER BY pg_relation_size(indexrelid) DESC;" >> "$LOG_FILE" 2>&1

echo "=== Maintenance Completed: $(date) ===" >> "$LOG_FILE"
```

---

## 7.10 Chapter Summary

| Operation | Lock Level | Reclaims Space to OS? | Production Safe? |
|-----------|-----------|----------------------|------------------|
| VACUUM | ShareUpdateExclusive | ❌ No (reuse only) | ✅ Yes |
| VACUUM FULL | AccessExclusive | ✅ Yes | ⚠️ No (blocks all) |
| ANALYZE | ShareUpdateExclusive | N/A | ✅ Yes |
| REINDEX | AccessExclusive | ✅ Yes | ⚠️ No (blocks writes) |
| REINDEX CONCURRENTLY | ShareUpdateExclusive | ✅ Yes | ✅ Yes |
| pg_repack | Minimal | ✅ Yes | ✅ Yes |

---

*Next Chapter: [Chapter 8 — User and Role Management](./Chapter-08-User-and-Role-Management.md)*
