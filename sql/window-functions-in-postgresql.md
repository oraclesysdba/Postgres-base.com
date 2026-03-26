# Window Functions in PostgreSQL

> **Versions:** PostgreSQL 9.6 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17

## Overview

**Window functions** perform calculations across a set of rows related to the current row — without collapsing them into a single output row the way aggregate functions do. They are essential for ranking, running totals, moving averages, lead/lag comparisons, and percentile calculations. This article covers all major window functions with practical, runnable examples.

## Prerequisites

- PostgreSQL 9.6 or higher installed (all examples compatible)
- A database with table-creation privileges

## Setup

```sql
DROP TABLE IF EXISTS sales;

CREATE TABLE sales (
    id           SERIAL PRIMARY KEY,
    employee     TEXT NOT NULL,
    department   TEXT NOT NULL,
    sale_date    DATE NOT NULL,
    amount       NUMERIC(10,2) NOT NULL
);

INSERT INTO sales (employee, department, sale_date, amount) VALUES
('Alice',   'Electronics', '2024-01-15', 1500.00),
('Bob',     'Electronics', '2024-01-20', 2300.00),
('Alice',   'Electronics', '2024-02-10', 1800.00),
('Charlie', 'Electronics', '2024-02-15', 2700.00),
('Bob',     'Electronics', '2024-03-05', 1200.00),
('Diana',   'Clothing',    '2024-01-10', 900.00),
('Eve',     'Clothing',    '2024-01-25', 1100.00),
('Diana',   'Clothing',    '2024-02-14', 1400.00),
('Eve',     'Clothing',    '2024-02-28', 1600.00),
('Diana',   'Clothing',    '2024-03-10', 800.00),
('Frank',   'Furniture',   '2024-01-05', 3200.00),
('Grace',   'Furniture',   '2024-01-18', 2800.00),
('Frank',   'Furniture',   '2024-02-22', 3500.00),
('Grace',   'Furniture',   '2024-03-01', 4100.00),
('Frank',   'Furniture',   '2024-03-15', 2900.00);
```

## Window Function Syntax

```sql
function_name (expression) OVER (
    [PARTITION BY partition_expression]
    [ORDER BY sort_expression [ASC | DESC]]
    [frame_clause]
)
```

- **PARTITION BY** divides rows into groups (like GROUP BY, but without collapsing).
- **ORDER BY** defines the row ordering within each partition.
- **Frame clause** controls which rows relative to the current row are included (default: `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`).

## Ranking Functions

### ROW_NUMBER()

Assigns a unique sequential integer to each row within its partition.

```sql
SELECT
    employee,
    department,
    amount,
    ROW_NUMBER() OVER (PARTITION BY department ORDER BY amount DESC) AS row_num
FROM sales;
```

**Output:**
```
 employee | department  | amount  | row_num
----------+-------------+---------+---------
 Diana    | Clothing    | 1400.00 |       1
 Eve      | Clothing    | 1600.00 |       2
 Eve      | Clothing    | 1100.00 |       3
 Diana    | Clothing    |  900.00 |       4
 Diana    | Clothing    |  800.00 |       5
 Charlie  | Electronics | 2700.00 |       1
 Bob      | Electronics | 2300.00 |       2
 Alice    | Electronics | 1800.00 |       3
 ...
```

### RANK() and DENSE_RANK()

`RANK()` leaves gaps in ranking for ties. `DENSE_RANK()` does not.

```sql
SELECT
    employee,
    department,
    amount,
    RANK()       OVER (PARTITION BY department ORDER BY amount DESC) AS rnk,
    DENSE_RANK() OVER (PARTITION BY department ORDER BY amount DESC) AS dense_rnk
FROM sales;
```

### NTILE(n)

Divides rows into **n** roughly equal buckets.

```sql
SELECT
    employee,
    department,
    amount,
    NTILE(3) OVER (PARTITION BY department ORDER BY amount DESC) AS bucket
FROM sales;
```

### Practical: Top-N Per Group

A common pattern — get the top 2 sales per department:

```sql
SELECT * FROM (
    SELECT
        employee,
        department,
        amount,
        ROW_NUMBER() OVER (PARTITION BY department ORDER BY amount DESC) AS rn
    FROM sales
) ranked
WHERE rn <= 2;
```

**Output:**
```
 employee | department  | amount  | rn
----------+-------------+---------+----
 Eve      | Clothing    | 1600.00 |  1
 Diana    | Clothing    | 1400.00 |  2
 Charlie  | Electronics | 2700.00 |  1
 Bob      | Electronics | 2300.00 |  2
 Grace    | Furniture   | 4100.00 |  1
 Frank    | Furniture   | 3500.00 |  2
```

## Aggregate Window Functions

Standard aggregate functions (`SUM`, `AVG`, `COUNT`, `MIN`, `MAX`) work as window functions when used with `OVER()`.

### Running Total

```sql
SELECT
    employee,
    department,
    sale_date,
    amount,
    SUM(amount) OVER (
        PARTITION BY department
        ORDER BY sale_date
    ) AS running_total
FROM sales
ORDER BY department, sale_date;
```

### Department Average Alongside Each Row

```sql
SELECT
    employee,
    department,
    amount,
    ROUND(AVG(amount) OVER (PARTITION BY department), 2) AS dept_avg,
    amount - ROUND(AVG(amount) OVER (PARTITION BY department), 2) AS diff_from_avg
FROM sales;
```

### COUNT with Window

```sql
SELECT
    employee,
    department,
    COUNT(*) OVER (PARTITION BY department) AS dept_sales_count,
    COUNT(*) OVER () AS total_sales_count
FROM sales;
```

## Value Functions

### LAG() and LEAD()

Access the value of a row **before** or **after** the current row.

```sql
SELECT
    employee,
    sale_date,
    amount,
    LAG(amount, 1)  OVER (PARTITION BY employee ORDER BY sale_date) AS prev_sale,
    LEAD(amount, 1) OVER (PARTITION BY employee ORDER BY sale_date) AS next_sale,
    amount - LAG(amount, 1) OVER (PARTITION BY employee ORDER BY sale_date) AS change
FROM sales
ORDER BY employee, sale_date;
```

**Output:**
```
 employee | sale_date  | amount  | prev_sale | next_sale |  change
----------+------------+---------+-----------+-----------+---------
 Alice    | 2024-01-15 | 1500.00 |           |  1800.00  |
 Alice    | 2024-02-10 | 1800.00 |  1500.00  |           |  300.00
 Bob      | 2024-01-20 | 2300.00 |           |  1200.00  |
 Bob      | 2024-03-05 | 1200.00 |  2300.00  |           | -1100.00
 ...
```

### FIRST_VALUE(), LAST_VALUE(), NTH_VALUE()

```sql
SELECT
    employee,
    department,
    amount,
    FIRST_VALUE(amount) OVER w AS first_sale,
    LAST_VALUE(amount)  OVER w AS last_sale,
    NTH_VALUE(amount, 2) OVER w AS second_sale
FROM sales
WINDOW w AS (
    PARTITION BY department
    ORDER BY sale_date
    ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
);
```

> **Important:** `LAST_VALUE` and `NTH_VALUE` require an explicit frame clause (`ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`) to see all rows in the partition. The default frame only goes up to the current row.

## Frame Clauses

The frame clause controls which rows the window function operates over, relative to the current row.

```
ROWS BETWEEN frame_start AND frame_end
RANGE BETWEEN frame_start AND frame_end
GROUPS BETWEEN frame_start AND frame_end  -- PostgreSQL 11+
```

Frame boundaries:
- `UNBOUNDED PRECEDING` — partition start
- `N PRECEDING` — N rows before current
- `CURRENT ROW`
- `N FOLLOWING` — N rows after current
- `UNBOUNDED FOLLOWING` — partition end

### Moving Average (3-row window)

```sql
SELECT
    employee,
    sale_date,
    amount,
    ROUND(AVG(amount) OVER (
        ORDER BY sale_date
        ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING
    ), 2) AS moving_avg_3
FROM sales
ORDER BY sale_date;
```

### Cumulative Max

```sql
SELECT
    sale_date,
    amount,
    MAX(amount) OVER (
        ORDER BY sale_date
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS cumulative_max
FROM sales
ORDER BY sale_date;
```

## Named Windows (WINDOW Clause)

Avoid repetition when multiple columns share the same window definition.

```sql
SELECT
    employee,
    department,
    amount,
    SUM(amount)   OVER w AS dept_total,
    AVG(amount)   OVER w AS dept_avg,
    RANK()        OVER w AS dept_rank
FROM sales
WINDOW w AS (PARTITION BY department ORDER BY amount DESC);
```

## FILTER Clause with Window Functions (PostgreSQL 9.4+)

```sql
SELECT
    employee,
    department,
    sale_date,
    amount,
    SUM(amount) FILTER (WHERE amount > 1500)
        OVER (PARTITION BY department ORDER BY sale_date) AS running_big_sales
FROM sales
ORDER BY department, sale_date;
```

## Percent Rank and Cumulative Distribution

```sql
SELECT
    employee,
    department,
    amount,
    ROUND(PERCENT_RANK()  OVER w::numeric, 3) AS pct_rank,
    ROUND(CUME_DIST()     OVER w::numeric, 3) AS cume_dist
FROM sales
WINDOW w AS (PARTITION BY department ORDER BY amount);
```

## Notes

- Window functions are evaluated **after** `WHERE`, `GROUP BY`, and `HAVING` but **before** `ORDER BY` and `LIMIT`.
- You **cannot** use window functions in `WHERE` or `HAVING` clauses. Wrap in a subquery or CTE.
- `ROWS` vs `RANGE`: `ROWS` counts physical rows. `RANGE` groups rows with the same `ORDER BY` value. `GROUPS` (PostgreSQL 11+) counts peer groups.
- **Performance:** Window functions require a sort. Ensure appropriate indexes exist on `PARTITION BY` and `ORDER BY` columns for large datasets.
- Named windows (`WINDOW w AS (...)`) improve readability and reduce errors when reusing the same specification.

## See Also

- [Common Table Expressions (CTEs) in PostgreSQL](../sql/common-table-expressions-postgresql.md)
- [JSONB Operators and Indexing in PostgreSQL 16](../jsonb/jsonb-operators-indexing-postgresql-16.md)
- [EXPLAIN ANALYZE Deep Dive](../performance/explain-analyze-deep-dive.md)
- [Window Functions — PostgreSQL Documentation](https://www.postgresql.org/docs/16/tutorial-window.html)
