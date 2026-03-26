-- =============================================================================
-- Script:  table_bloat_check.sql
-- Purpose: Identify table bloat in PostgreSQL by comparing actual table size
--          against estimated live data size. Returns tables with significant
--          wasted space that may benefit from VACUUM FULL or pg_repack.
-- Author:  postgres-base
-- Version: 1.2
-- Tested:  PostgreSQL 13, 14, 15, 16, 17
-- =============================================================================

-- This query estimates table bloat by comparing the actual table size
-- (from pg_class) against the expected size based on row count and average
-- row width (from pg_stats and pg_statistic). Tables with a bloat ratio
-- above 2.0 are candidates for maintenance.

WITH table_stats AS (
    SELECT
        schemaname,
        tablename,
        -- Actual size on disk
        pg_relation_size(schemaname || '.' || tablename) AS table_bytes,
        pg_total_relation_size(schemaname || '.' || tablename) AS total_bytes,
        -- Row estimates from pg_stat_user_tables
        n_live_tup,
        n_dead_tup,
        last_vacuum,
        last_autovacuum,
        last_analyze,
        last_autoanalyze
    FROM pg_stat_user_tables
    WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
),
bloat_estimate AS (
    SELECT
        ts.schemaname,
        ts.tablename,
        ts.table_bytes,
        ts.total_bytes,
        ts.n_live_tup,
        ts.n_dead_tup,
        -- Estimate expected size: (live tuples) * (average row width + 28 bytes overhead)
        -- The 28-byte overhead accounts for tuple header (23 bytes) + alignment padding
        CASE
            WHEN ts.n_live_tup = 0 THEN 0
            ELSE ts.n_live_tup * (
                COALESCE(
                    (SELECT SUM(avg_width) FROM pg_stats
                     WHERE schemaname = ts.schemaname
                       AND tablename = ts.tablename), 0
                ) + 28
            )
        END AS expected_bytes,
        ts.last_vacuum,
        ts.last_autovacuum
    FROM table_stats ts
)
SELECT
    schemaname                                   AS schema,
    tablename                                    AS table_name,
    pg_size_pretty(table_bytes)                  AS table_size,
    pg_size_pretty(total_bytes)                  AS total_size,
    n_live_tup                                   AS live_rows,
    n_dead_tup                                   AS dead_rows,
    CASE
        WHEN n_live_tup + n_dead_tup = 0 THEN 0
        ELSE ROUND(100.0 * n_dead_tup / (n_live_tup + n_dead_tup), 1)
    END                                          AS dead_pct,
    pg_size_pretty(expected_bytes::bigint)        AS estimated_data_size,
    pg_size_pretty(
        GREATEST(table_bytes - expected_bytes, 0)::bigint
    )                                            AS estimated_bloat,
    CASE
        WHEN expected_bytes = 0 THEN 0
        ELSE ROUND((table_bytes::numeric / expected_bytes), 2)
    END                                          AS bloat_ratio,
    COALESCE(
        TO_CHAR(last_vacuum, 'YYYY-MM-DD HH24:MI'),
        TO_CHAR(last_autovacuum, 'YYYY-MM-DD HH24:MI'),
        'never'
    )                                            AS last_vacuumed
FROM bloat_estimate
WHERE table_bytes > 8192  -- Ignore tiny tables (1 page = 8KB)
ORDER BY (table_bytes - expected_bytes) DESC
LIMIT 30;

-- =============================================================================
-- SAMPLE OUTPUT:
-- =============================================================================
--  schema |  table_name  | table_size | total_size | live_rows | dead_rows | dead_pct | estimated_data_size | estimated_bloat | bloat_ratio | last_vacuumed
-- --------+--------------+------------+------------+-----------+-----------+----------+---------------------+-----------------+-------------+----------------
--  public | order_items   | 2560 MB    | 3200 MB    |  5000000  |   1200000 |     19.4 | 1280 MB             | 1280 MB         |        2.00 | 2024-03-15 02:00
--  public | audit_log     | 1800 MB    | 2100 MB    |  2000000  |    800000 |     28.6 | 640 MB              | 1160 MB         |        2.81 | 2024-03-10 03:00
--  public | sessions      | 512 MB     | 640 MB     |   100000  |    450000 |     81.8 | 32 MB               | 480 MB          |       16.00 | never
-- --------+--------------+------------+------------+-----------+-----------+----------+---------------------+-----------------+-------------+----------------
--
-- INTERPRETATION:
-- - bloat_ratio > 2.0  : Table has significant bloat. Consider VACUUM FULL or pg_repack.
-- - bloat_ratio > 5.0  : Severe bloat. VACUUM FULL recommended (causes exclusive lock).
-- - dead_pct > 20%     : Autovacuum may not be keeping up. Check autovacuum settings.
-- - last_vacuumed = never : Autovacuum may be disabled or not triggering for this table.
--
-- REMEDIATION:
-- 1. For moderate bloat: VACUUM (VERBOSE) schema.table_name;
-- 2. For severe bloat:   VACUUM FULL schema.table_name; (exclusive lock!)
-- 3. For zero-downtime:  pg_repack --table schema.table_name -d your_database
-- =============================================================================
