-- =============================================================================
-- Script:  index_usage_report.sql
-- Purpose: Report on index usage across all user tables. Identifies unused
--          indexes, duplicate indexes, and oversized indexes to help reclaim
--          disk space and improve write performance.
-- Author:  postgres-base
-- Version: 1.0
-- Tested:  PostgreSQL 13, 14, 15, 16, 17
-- =============================================================================

-- PART 1: Index usage statistics
-- Shows how often each index is actually scanned vs. its size on disk.
-- Indexes with 0 scans since last stats reset are candidates for removal.

SELECT
    schemaname                                      AS schema,
    relname                                         AS table_name,
    indexrelname                                     AS index_name,
    idx_scan                                        AS times_used,
    idx_tup_read                                    AS tuples_read,
    idx_tup_fetch                                   AS tuples_fetched,
    pg_size_pretty(pg_relation_size(indexrelid))     AS index_size,
    CASE
        WHEN idx_scan = 0 THEN 'UNUSED'
        WHEN idx_scan < 50 THEN 'RARELY USED'
        ELSE 'ACTIVE'
    END                                             AS status
FROM pg_stat_user_indexes
WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
ORDER BY idx_scan ASC, pg_relation_size(indexrelid) DESC;

-- =============================================================================
-- PART 2: Unused indexes (safe to review for removal)
-- These indexes have never been scanned but occupy disk space
-- and slow down INSERT/UPDATE/DELETE operations.
-- =============================================================================

SELECT
    schemaname                                      AS schema,
    relname                                         AS table_name,
    indexrelname                                     AS index_name,
    pg_size_pretty(pg_relation_size(indexrelid))     AS index_size,
    idx_scan                                        AS scans
FROM pg_stat_user_indexes
WHERE idx_scan = 0
  AND schemaname NOT IN ('pg_catalog', 'information_schema')
  -- Exclude primary keys and unique constraints (usually needed for integrity)
  AND indexrelid NOT IN (
      SELECT conindid FROM pg_constraint
      WHERE contype IN ('p', 'u')
  )
ORDER BY pg_relation_size(indexrelid) DESC;

-- =============================================================================
-- PART 3: Duplicate indexes
-- Identifies indexes that cover the same columns on the same table.
-- Keeping duplicates wastes space and slows writes.
-- =============================================================================

SELECT
    a.indrelid::regclass                            AS table_name,
    a.indexrelid::regclass                          AS index_1,
    b.indexrelid::regclass                          AS index_2,
    pg_size_pretty(pg_relation_size(a.indexrelid))  AS index_1_size,
    pg_size_pretty(pg_relation_size(b.indexrelid))  AS index_2_size
FROM pg_index a
JOIN pg_index b
    ON a.indrelid = b.indrelid
   AND a.indexrelid < b.indexrelid           -- avoid self-join and duplicates
   AND a.indkey::text = b.indkey::text       -- same column set
WHERE a.indrelid::regclass::text NOT LIKE 'pg_%';

-- =============================================================================
-- PART 4: Index size vs table size ratio
-- Helps find tables where indexes are disproportionately large.
-- =============================================================================

SELECT
    t.schemaname                                        AS schema,
    t.relname                                           AS table_name,
    pg_size_pretty(pg_relation_size(t.relid))           AS table_size,
    pg_size_pretty(pg_indexes_size(t.relid))            AS indexes_size,
    CASE
        WHEN pg_relation_size(t.relid) = 0 THEN 0
        ELSE ROUND(
            100.0 * pg_indexes_size(t.relid) / pg_relation_size(t.relid), 1
        )
    END                                                 AS idx_to_tbl_pct,
    (SELECT COUNT(*) FROM pg_index WHERE indrelid = t.relid) AS num_indexes
FROM pg_stat_user_tables t
WHERE t.schemaname NOT IN ('pg_catalog', 'information_schema')
ORDER BY pg_indexes_size(t.relid) DESC
LIMIT 20;

-- =============================================================================
-- SAMPLE OUTPUT (Part 1):
-- =============================================================================
--  schema |  table_name  |      index_name          | times_used | tuples_read | tuples_fetched | index_size | status
-- --------+--------------+--------------------------+------------+-------------+----------------+------------+-----------
--  public | audit_log    | idx_audit_old_col        |          0 |           0 |              0 | 256 MB     | UNUSED
--  public | orders       | idx_orders_legacy_status  |          0 |           0 |              0 | 128 MB     | UNUSED
--  public | users        | idx_users_email           |     982341 |     1203445 |        1100320 | 64 MB      | ACTIVE
-- --------+--------------+--------------------------+------------+-------------+----------------+------------+-----------
--
-- NOTES:
-- - Always verify pg_stat_user_indexes after a fresh stats reset
--   (SELECT pg_stat_reset(); -- resets ALL stats, use with caution)
-- - Check if the unused index is required by a unique or foreign key constraint
-- - Wait at least one full business cycle before dropping unused indexes
-- - Use: DROP INDEX CONCURRENTLY IF EXISTS index_name; (non-blocking)
-- =============================================================================
