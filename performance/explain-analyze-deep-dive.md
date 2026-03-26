# EXPLAIN ANALYZE Deep Dive in PostgreSQL

> **Versions:** PostgreSQL 13 | 14 | 15 | 16 | 17

## Overview

`EXPLAIN ANALYZE` is the most important performance diagnostic tool in PostgreSQL. It executes a query, measures actual execution time and row counts, and displays the full query plan. This article covers how to read query plans, identify bottlenecks, and optimize slow queries.

## Prerequisites

- PostgreSQL 13 or higher installed
- A database with test data (setup provided below)

## Setup

```sql
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS customers CASCADE;

CREATE TABLE customers (
    id        SERIAL PRIMARY KEY,
    name      TEXT NOT NULL,
    email     TEXT NOT NULL,
    region    TEXT NOT NULL,
    created   DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE orders (
    id          SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    product     TEXT NOT NULL,
    amount      NUMERIC(10,2) NOT NULL,
    status      TEXT NOT NULL DEFAULT 'pending',
    order_date  DATE NOT NULL DEFAULT CURRENT_DATE
);

-- Insert 10,000 customers
INSERT INTO customers (name, email, region, created)
SELECT
    'Customer ' || i,
    'customer' || i || '@example.com',
    (ARRAY['North','South','East','West'])[1 + (i % 4)],
    CURRENT_DATE - (random() * 730)::int
FROM generate_series(1, 10000) AS i;

-- Insert 100,000 orders
INSERT INTO orders (customer_id, product, amount, status, order_date)
SELECT
    1 + (random() * 9999)::int,
    (ARRAY['Widget','Gadget','Sprocket','Bolt','Nut'])[1 + (i % 5)],
    (random() * 500 + 10)::numeric(10,2),
    (ARRAY['pending','shipped','delivered','cancelled'])[1 + (i % 4)],
    CURRENT_DATE - (random() * 365)::int
FROM generate_series(1, 100000) AS i;

-- Analyze tables so statistics are up to date
ANALYZE customers;
ANALYZE orders;
```

## EXPLAIN vs EXPLAIN ANALYZE

| Command | Runs the query? | Shows actual times? | Use case |
|---|---|---|---|
| `EXPLAIN` | No | No (estimates only) | Quick plan check, safe for DML |
| `EXPLAIN ANALYZE` | **Yes** | **Yes** | Performance tuning (read queries) |

> **Warning:** `EXPLAIN ANALYZE` **executes** the query. For `INSERT`, `UPDATE`, `DELETE`, wrap in a transaction and roll back:
> ```sql
> BEGIN;
> EXPLAIN ANALYZE DELETE FROM orders WHERE status = 'cancelled';
> ROLLBACK;
> ```

## Basic Usage

```sql
EXPLAIN ANALYZE
SELECT * FROM orders WHERE customer_id = 42;
```

**Output:**
```
 Seq Scan on orders  (cost=0.00..2137.00 rows=10 width=52) (actual time=0.521..8.234 rows=12 loops=1)
   Filter: (customer_id = 42)
   Rows Removed by Filter: 99988
 Planning Time: 0.089 ms
 Execution Time: 8.262 ms
```

## Reading a Query Plan

### Key Fields

- **cost=0.00..2137.00** — Estimated startup cost and total cost (in arbitrary units)
- **rows=10** — Estimated row count
- **actual time=0.521..8.234** — Actual startup and total time in milliseconds
- **rows=12** — Actual row count
- **loops=1** — Number of times this node executed
- **Rows Removed by Filter** — Rows examined but discarded

### Red Flags

| Indicator | Problem |
|---|---|
| `Seq Scan` on large table | Missing or unused index |
| Estimated rows ≠ actual rows | Stale statistics (`ANALYZE` needed) |
| `Rows Removed by Filter` is very high | Filter is not selective |
| `Sort Method: external merge Disk` | `work_mem` too low |
| Many `loops` with nested loop joins | Consider hash or merge join |

## Output Formats

```sql
-- JSON format (parseable by tools)
EXPLAIN (ANALYZE, FORMAT JSON) SELECT ...;

-- YAML format
EXPLAIN (ANALYZE, FORMAT YAML) SELECT ...;

-- Text with buffers and timing
EXPLAIN (ANALYZE, BUFFERS, TIMING) SELECT ...;

-- Verbose: shows output columns, schema-qualified names
EXPLAIN (ANALYZE, VERBOSE) SELECT ...;
```

### BUFFERS Output

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM orders WHERE customer_id = 42;
```

**Output:**
```
 Seq Scan on orders  (cost=...) (actual time=...)
   Filter: (customer_id = 42)
   Buffers: shared hit=1137
 Planning Time: 0.089 ms
 Execution Time: 8.262 ms
```

- **shared hit** — Pages read from cache (fast)
- **shared read** — Pages read from disk (slow)
- **shared dirtied** — Pages modified
- **shared written** — Pages written to disk

## Common Scan Types

### Sequential Scan (Seq Scan)

Reads every row in the table. Expected when:
- Table is small
- Query returns a large portion of rows
- No suitable index exists

### Index Scan

Reads the index, then fetches matching rows from the table heap:

```sql
CREATE INDEX idx_orders_customer ON orders(customer_id);

EXPLAIN ANALYZE
SELECT * FROM orders WHERE customer_id = 42;
```

**Output:**
```
 Index Scan using idx_orders_customer on orders  (cost=0.29..41.88 rows=10 width=52) (actual time=0.028..0.052 rows=12 loops=1)
   Index Cond: (customer_id = 42)
 Planning Time: 0.125 ms
 Execution Time: 0.074 ms
```

### Index Only Scan

The fastest — reads only the index, never touches the table heap. Requires the index to contain all queried columns and the table to be recently vacuumed:

```sql
EXPLAIN ANALYZE
SELECT customer_id FROM orders WHERE customer_id = 42;
```

### Bitmap Index Scan + Bitmap Heap Scan

Used when multiple rows match — builds a bitmap of matching pages, then reads those pages:

```sql
EXPLAIN ANALYZE
SELECT * FROM orders WHERE customer_id BETWEEN 100 AND 200;
```

## Common Join Types

### Nested Loop

Best for small result sets and indexed lookups:

```sql
EXPLAIN ANALYZE
SELECT c.name, o.product, o.amount
FROM customers c
JOIN orders o ON o.customer_id = c.id
WHERE c.id = 42;
```

### Hash Join

Best for large unsorted datasets:

```sql
EXPLAIN ANALYZE
SELECT c.region, SUM(o.amount)
FROM customers c
JOIN orders o ON o.customer_id = c.id
GROUP BY c.region;
```

### Merge Join

Best when both inputs are sorted:

```sql
SET enable_hashjoin = off;  -- Force merge join for demonstration
EXPLAIN ANALYZE
SELECT c.name, o.amount
FROM customers c
JOIN orders o ON o.customer_id = c.id
ORDER BY c.id;
RESET enable_hashjoin;
```

## Practical Optimization Examples

### Example 1: Missing Index

```sql
-- Slow: Seq Scan
EXPLAIN ANALYZE
SELECT * FROM orders WHERE status = 'cancelled' AND order_date > '2024-06-01';

-- Fix: composite index
CREATE INDEX idx_orders_status_date ON orders(status, order_date);

-- Fast: Index Scan
EXPLAIN ANALYZE
SELECT * FROM orders WHERE status = 'cancelled' AND order_date > '2024-06-01';
```

### Example 2: Stale Statistics

```sql
-- After bulk operations, row estimates may be wrong
-- Fix: update statistics
ANALYZE orders;
```

### Example 3: work_mem Too Low

```sql
-- Check current setting
SHOW work_mem;

-- If you see "Sort Method: external merge Disk" in the plan:
SET work_mem = '256MB';
EXPLAIN ANALYZE
SELECT * FROM orders ORDER BY amount DESC;
RESET work_mem;
```

## Notes

- Always run `ANALYZE` on tables after bulk data changes — stale statistics lead to bad plans.
- Use `EXPLAIN (ANALYZE, BUFFERS)` to see I/O patterns — `shared read` indicates cache misses.
- **Do not** use `EXPLAIN ANALYZE` on destructive DML without a transaction wrapper.
- In PostgreSQL 16+, `EXPLAIN` shows **JIT compilation** details when JIT is activated.
- Use [explain.dalibo.com](https://explain.dalibo.com/) or [explain.depesz.com](https://explain.depesz.com/) to visualize complex plans.

## See Also

- [Window Functions in PostgreSQL](../sql/window-functions-in-postgresql.md)
- [JSONB Operators & Indexing in PostgreSQL 16](../jsonb/jsonb-operators-indexing-postgresql-16.md)
- [EXPLAIN — PostgreSQL Documentation](https://www.postgresql.org/docs/16/sql-explain.html)
- [Using EXPLAIN — PostgreSQL Documentation](https://www.postgresql.org/docs/16/using-explain.html)
