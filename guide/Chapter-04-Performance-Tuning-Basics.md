# Chapter 4: Performance Tuning Basics

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 4.1 Understanding the PostgreSQL Query Planner

PostgreSQL uses a **cost-based query optimizer** to determine the most efficient execution plan for every SQL query. The planner estimates the cost of different strategies and chooses the plan with the lowest estimated total cost.

### How the Query Planner Works

```
┌────────────────────────────────────────────────────────┐
│                   SQL Query                             │
│            SELECT * FROM employees                      │
│            WHERE salary > 80000;                        │
└──────────────────────┬─────────────────────────────────┘
                       ▼
┌──────────────────────────────────────────────────────────┐
│  1. PARSER           → SQL → Parse Tree                  │
├──────────────────────────────────────────────────────────┤
│  2. REWRITER         → Apply Rules & Views               │
├──────────────────────────────────────────────────────────┤
│  3. PLANNER/OPTIMIZER                                    │
│     ┌───────────────────────────────────────────────┐    │
│     │  • Generate possible plans                    │    │
│     │  • Estimate costs using statistics            │    │
│     │  • Choose lowest-cost plan                    │    │
│     │                                               │    │
│     │  Strategies Considered:                       │    │
│     │  ├── Sequential Scan (full table scan)        │    │
│     │  ├── Index Scan (B-tree lookup)               │    │
│     │  ├── Bitmap Heap Scan (combined indexes)      │    │
│     │  ├── Index Only Scan (covers all columns)     │    │
│     │  └── Parallel Seq Scan (multi-core)           │    │
│     └───────────────────────────────────────────────┘    │
├──────────────────────────────────────────────────────────┤
│  4. EXECUTOR         → Execute the chosen plan           │
└──────────────────────────────────────────────────────────┘
```

### Key Cost Parameters

| Parameter | Default | Description |
|-----------|---------|-------------|
| `seq_page_cost` | 1.0 | Cost of a sequential disk page read |
| `random_page_cost` | 4.0 | Cost of a random disk page read |
| `cpu_tuple_cost` | 0.01 | Cost of processing each row |
| `cpu_index_tuple_cost` | 0.005 | Cost of processing each index entry |
| `cpu_operator_cost` | 0.0025 | Cost of each operator or function call |
| `effective_cache_size` | 4GB | Planner's estimate of cache available for a query |

> **💡 Oracle DBA Tip:** PostgreSQL's planner is analogous to Oracle's Cost-Based Optimizer (CBO). The cost units are arbitrary (not in seconds/milliseconds) — they represent relative costs. Oracle uses `optimizer_mode` and `db_file_multiblock_read_count`; PostgreSQL uses `random_page_cost` and `effective_cache_size`.

### Statistics: The Foundation of Good Plans

The planner relies on **table statistics** stored in `pg_statistic` (accessed via `pg_stats` view):

```sql
-- View statistics for a table
SELECT
    attname AS column_name,
    n_distinct,
    most_common_vals,
    most_common_freqs,
    correlation
FROM pg_stats
WHERE tablename = 'employees';

-- Check table statistics
SELECT
    relname,
    reltuples AS estimated_rows,
    relpages AS pages,
    pg_size_pretty(pg_relation_size(oid)) AS size
FROM pg_class
WHERE relname = 'employees';

-- Manually update statistics
ANALYZE employees;
ANALYZE employees(salary, department_id);  -- Specific columns
```

---

## 4.2 Using EXPLAIN and EXPLAIN ANALYZE

### EXPLAIN — Show the Planned Execution Plan

```sql
-- Basic EXPLAIN
EXPLAIN SELECT * FROM employees WHERE salary > 80000;
```

Output:
```
Seq Scan on employees  (cost=0.00..1.12 rows=3 width=140)
  Filter: (salary > 80000::numeric)
```

### EXPLAIN ANALYZE — Show Actual Execution Plan

```sql
-- EXPLAIN ANALYZE (actually runs the query!)
EXPLAIN ANALYZE SELECT * FROM employees WHERE salary > 80000;
```

Output:
```
Seq Scan on employees  (cost=0.00..1.12 rows=3 width=140)
                       (actual time=0.015..0.020 rows=5 loops=1)
  Filter: (salary > 80000::numeric)
  Rows Removed by Filter: 5
Planning Time: 0.085 ms
Execution Time: 0.042 ms
```

### EXPLAIN Options

```sql
-- All options combined
EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT TEXT)
SELECT * FROM employees WHERE salary > 80000;

-- JSON format (useful for tools)
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
SELECT e.*, d.dept_name
FROM employees e
JOIN departments d ON e.department_id = d.dept_id
WHERE e.salary > 80000;

-- BUFFERS — shows buffer usage (very important for tuning)
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM employees WHERE emp_id = 5;
```

| EXPLAIN Option | Description |
|----------------|-------------|
| `ANALYZE` | Actually executes the query and shows actual times |
| `BUFFERS` | Shows buffer hit/miss information |
| `VERBOSE` | Shows additional detail (schema names, output columns) |
| `COSTS` | Shows estimated costs (default: on) |
| `TIMING` | Shows actual timing (default: on with ANALYZE) |
| `FORMAT` | Output format: TEXT (default), JSON, XML, YAML |
| `WAL` | Shows WAL usage information (PG 13+) |
| `SETTINGS` | Shows modified configuration parameters (PG 12+) |

> **⚠️ Warning:** `EXPLAIN ANALYZE` actually executes the query! For INSERT/UPDATE/DELETE, wrap in a transaction and rollback:
> ```sql
> BEGIN;
> EXPLAIN ANALYZE DELETE FROM employees WHERE is_active = false;
> ROLLBACK;
> ```

---

## 4.3 Reading Query Execution Plans

### Scan Types

| Scan Type | Description | When Used | Oracle Equivalent |
|-----------|-------------|-----------|-------------------|
| **Seq Scan** | Full table scan, reads all pages | Small tables or non-selective filter | TABLE ACCESS FULL |
| **Index Scan** | Uses B-tree index, fetches rows from heap | Selective queries with index | INDEX RANGE SCAN |
| **Index Only Scan** | Reads data from index only (no heap access) | All requested columns in index | INDEX FAST FULL SCAN |
| **Bitmap Index Scan** | Scans index, builds bitmap of pages, then fetches | Multiple indexes combined or moderate selectivity | — (no Oracle equivalent) |
| **Bitmap Heap Scan** | Fetches pages identified by Bitmap Index Scan | Used with Bitmap Index Scan | — |

### Join Types

| Join Method | Description | When Used |
|-------------|-------------|-----------|
| **Nested Loop** | For each row in outer, scan inner | Small result sets, indexed inner table |
| **Hash Join** | Build hash table on smaller set, probe with larger | Equality joins, medium-to-large data |
| **Merge Join** | Merge two pre-sorted inputs | Both inputs sorted (or can be cheaply sorted) |

### Understanding Plan Output

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT e.first_name, e.salary, d.dept_name
FROM employees e
JOIN departments d ON e.department_id = d.dept_id
WHERE e.salary > 80000
ORDER BY e.salary DESC;
```

```
Sort  (cost=2.44..2.45 rows=3 width=39)
      (actual time=0.065..0.067 rows=5 loops=1)
  Sort Key: e.salary DESC
  Sort Method: quicksort  Memory: 25kB
  ->  Hash Join  (cost=1.09..2.41 rows=3 width=39)
                 (actual time=0.035..0.048 rows=5 loops=1)
        Hash Cond: (e.department_id = d.dept_id)
        ->  Seq Scan on employees e  (cost=0.00..1.12 rows=3 width=26)
                                     (actual time=0.009..0.014 rows=5 loops=1)
              Filter: (salary > 80000::numeric)
              Rows Removed by Filter: 5
        ->  Hash  (cost=1.04..1.04 rows=4 width=21)
                  (actual time=0.010..0.010 rows=4 loops=1)
              Buckets: 1024  Batches: 1  Memory Usage: 9kB
              ->  Seq Scan on departments d  (cost=0.00..1.04 rows=4 width=21)
                                              (actual time=0.004..0.005 rows=4 loops=1)
Planning Time: 0.250 ms
Execution Time: 0.095 ms
Buffers: shared hit=3
```

### Key Metrics to Analyze

```
cost=startup_cost..total_cost
     ↑                ↑
     Cost before      Cost to produce
     first row        all rows

actual time=start_time..end_time rows=N loops=M
             ↑            ↑       ↑       ↑
             Time to      Time    Actual  Number of
             first row    to all  rows    iterations
```

### Red Flags in Execution Plans

| Red Flag | Symptom | Solution |
|----------|---------|----------|
| **Seq Scan on large table** | High row count with filter removing most rows | Add an index |
| **Estimated vs actual rows differ greatly** | `rows=1000` estimated but `rows=500000` actual | Run `ANALYZE` |
| **Nested Loop on large tables** | Very slow execution | May need index or different join strategy |
| **Sort using disk** | `Sort Method: external merge Disk: XkB` | Increase `work_mem` |
| **Buffers: shared read (many)** | High disk reads, low cache hits | Check `shared_buffers`, consider index |
| **Rows Removed by Filter (many)** | Scanning many rows but returning few | Add more selective index |

---

## 4.4 Query Optimization Techniques

### Technique 1: Add Appropriate Indexes

```sql
-- Before: Seq Scan (slow on large tables)
EXPLAIN ANALYZE SELECT * FROM employees WHERE email = 'john@co.com';
--  Seq Scan on employees  (cost=0.00..1000.00 rows=1 ...)

-- Solution: Create index
CREATE INDEX idx_emp_email ON employees(email);

-- After: Index Scan (fast)
EXPLAIN ANALYZE SELECT * FROM employees WHERE email = 'john@co.com';
--  Index Scan using idx_emp_email on employees  (cost=0.28..8.29 rows=1 ...)
```

### Technique 2: Use Covering Indexes

```sql
-- Query that reads from heap after index scan
EXPLAIN ANALYZE
SELECT first_name, last_name, salary FROM employees WHERE department_id = 1;

-- Create covering index (INCLUDE columns that are in SELECT)
CREATE INDEX idx_emp_dept_cover ON employees(department_id)
INCLUDE (first_name, last_name, salary);

-- Now: Index Only Scan (no heap access!)
EXPLAIN ANALYZE
SELECT first_name, last_name, salary FROM employees WHERE department_id = 1;
```

### Technique 3: Optimize JOINs

```sql
-- Ensure join columns are indexed
CREATE INDEX idx_emp_dept_id ON employees(department_id);

-- Use INNER JOIN instead of WHERE clause joins
-- Preferred:
SELECT e.*, d.dept_name
FROM employees e
INNER JOIN departments d ON e.department_id = d.dept_id;

-- Avoid Cartesian joins (unintentional CROSS JOIN)
```

### Technique 4: Optimize Subqueries

```sql
-- Slow: Correlated subquery (runs for each row)
SELECT e.first_name, e.salary
FROM employees e
WHERE e.salary > (
    SELECT AVG(salary) FROM employees WHERE department_id = e.department_id
);

-- Fast: Rewrite with JOIN
SELECT e.first_name, e.salary
FROM employees e
JOIN (
    SELECT department_id, AVG(salary) AS avg_sal
    FROM employees
    GROUP BY department_id
) dept_avg ON e.department_id = dept_avg.department_id
WHERE e.salary > dept_avg.avg_sal;
```

### Technique 5: Use EXISTS Instead of IN

```sql
-- Slower with IN (especially for large subquery results)
SELECT * FROM employees
WHERE department_id IN (
    SELECT dept_id FROM departments WHERE location = 'Building A'
);

-- Faster with EXISTS
SELECT * FROM employees e
WHERE EXISTS (
    SELECT 1 FROM departments d
    WHERE d.dept_id = e.department_id AND d.location = 'Building A'
);
```

### Technique 6: Adjust Memory Parameters

```sql
-- Increase work_mem for complex sorts/joins (per-operation)
SET work_mem = '256MB';

-- For specific sessions working on large queries
SET LOCAL work_mem = '512MB';  -- Only within the current transaction

-- Check current value
SHOW work_mem;

-- For maintenance operations (VACUUM, CREATE INDEX)
SET maintenance_work_mem = '1GB';
```

### Technique 7: Parallel Query Optimization

```sql
-- Check if parallel query is enabled
SHOW max_parallel_workers_per_gather;  -- Default: 2
SHOW parallel_tuple_cost;
SHOW parallel_setup_cost;
SHOW min_parallel_table_scan_size;

-- Force parallel query for testing
SET max_parallel_workers_per_gather = 4;
SET parallel_tuple_cost = 0;
SET parallel_setup_cost = 0;

-- Check parallel plan
EXPLAIN ANALYZE SELECT COUNT(*) FROM large_table WHERE status = 'active';
-- Gather  (cost=... rows=...)
--   Workers Planned: 4
--   Workers Launched: 4
--   ->  Parallel Seq Scan on large_table  (cost=... rows=...)
```

---

## 4.5 Index Optimization Strategies

### Strategy 1: Identify Missing Indexes

```sql
-- Find sequential scans that could benefit from indexes
SELECT
    schemaname,
    relname AS table_name,
    seq_scan AS sequential_scans,
    seq_tup_read AS rows_seq_scanned,
    idx_scan AS index_scans,
    n_live_tup AS live_rows
FROM pg_stat_user_tables
WHERE seq_scan > 100
  AND n_live_tup > 10000
  AND idx_scan < seq_scan
ORDER BY seq_tup_read DESC
LIMIT 20;
```

### Strategy 2: Find Unused Indexes

```sql
-- Indexes that are never used (candidates for removal)
SELECT
    schemaname || '.' || relname AS table,
    indexrelname AS index_name,
    idx_scan AS times_used,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size
FROM pg_stat_user_indexes
WHERE idx_scan = 0
  AND indexrelname NOT LIKE '%_pkey'
  AND schemaname = 'public'
ORDER BY pg_relation_size(indexrelid) DESC;
```

### Strategy 3: Multi-Column Index Ordering

```sql
-- Most selective column first (higher cardinality first)
-- If queries filter by status AND department:

-- Check cardinality
SELECT
    COUNT(DISTINCT status) AS status_cardinality,
    COUNT(DISTINCT department_id) AS dept_cardinality
FROM employees;

-- If department_id has higher cardinality, put it first
CREATE INDEX idx_emp_dept_status ON employees(department_id, status);
```

### Strategy 4: Partial Indexes for Common Filters

```sql
-- If most queries filter WHERE is_active = true
CREATE INDEX idx_active_emp ON employees(last_name, first_name)
WHERE is_active = true;

-- This index is much smaller and faster than a full index
```

### Strategy 5: Monitor Index Health

```sql
-- Index bloat estimation
SELECT
    nspname || '.' || relname AS table_name,
    indexrelname AS index_name,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size,
    idx_scan AS index_scans,
    round(100.0 * idx_scan / GREATEST(seq_scan + idx_scan, 1), 1) AS index_use_pct
FROM pg_stat_user_indexes
JOIN pg_class ON pg_class.oid = indexrelid
JOIN pg_namespace ON pg_namespace.oid = pg_class.relnamespace
ORDER BY pg_relation_size(indexrelid) DESC
LIMIT 20;
```

---

## 4.6 Performance Tuning Checklist

| # | Check | Action |
|---|-------|--------|
| 1 | Are statistics up to date? | Run `ANALYZE` on tables with stale stats |
| 2 | Are there sequential scans on large tables? | Add indexes for frequently filtered columns |
| 3 | Are estimated rows close to actual rows? | Run `ANALYZE`, increase `default_statistics_target` |
| 4 | Is `work_mem` sufficient? | Check for disk sorts in `EXPLAIN ANALYZE` |
| 5 | Are there unused indexes? | Remove them to reduce write overhead |
| 6 | Is `shared_buffers` properly sized? | Set to 25% of RAM |
| 7 | Is `effective_cache_size` correct? | Set to 50-75% of total RAM |
| 8 | Are queries using parallel execution? | Check `max_parallel_workers_per_gather` |
| 9 | Are there lock waits? | Check `pg_stat_activity` for blocked queries |
| 10 | Is autovacuum running efficiently? | Check `pg_stat_user_tables.last_autovacuum` |

---

## 4.7 Chapter Summary

| Topic | Key Takeaway |
|-------|-------------|
| Query Planner | Cost-based optimizer using table statistics |
| EXPLAIN | Shows planned execution; EXPLAIN ANALYZE shows actual results |
| Scan Types | Seq Scan, Index Scan, Index Only Scan, Bitmap Scan |
| Join Types | Nested Loop, Hash Join, Merge Join |
| Optimization | Add indexes, use covering indexes, rewrite subqueries |
| Memory | `work_mem` for sorts/joins, `shared_buffers` for cache |
| Parallel Query | Enable multi-core execution for large scans |

---

*Next Chapter: [Chapter 5 — Configuration Management](./Chapter-05-Configuration-Management.md)*
