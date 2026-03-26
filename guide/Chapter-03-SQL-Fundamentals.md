# Chapter 3: SQL Fundamentals

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 3.1 Writing Basic SQL Queries

PostgreSQL is one of the most SQL-standard-compliant databases available. This chapter covers essential SQL operations every DBA must master.

### Sample Database Schema

Throughout this chapter, we'll use the following tables:

```sql
-- Create sample tables for examples
CREATE TABLE departments (
    dept_id     SERIAL PRIMARY KEY,
    dept_name   VARCHAR(50) NOT NULL,
    location    VARCHAR(100)
);

CREATE TABLE employees (
    emp_id          SERIAL PRIMARY KEY,
    first_name      VARCHAR(50) NOT NULL,
    last_name       VARCHAR(50) NOT NULL,
    email           VARCHAR(100) UNIQUE NOT NULL,
    hire_date       DATE DEFAULT CURRENT_DATE,
    salary          NUMERIC(12,2),
    department_id   INTEGER REFERENCES departments(dept_id),
    manager_id      INTEGER REFERENCES employees(emp_id),
    is_active       BOOLEAN DEFAULT true
);

CREATE TABLE projects (
    project_id      SERIAL PRIMARY KEY,
    project_name    VARCHAR(100) NOT NULL,
    start_date      DATE,
    end_date        DATE,
    budget          NUMERIC(15,2)
);

CREATE TABLE emp_projects (
    emp_id      INTEGER REFERENCES employees(emp_id),
    project_id  INTEGER REFERENCES projects(project_id),
    role        VARCHAR(50),
    PRIMARY KEY (emp_id, project_id)
);

-- Insert sample data
INSERT INTO departments (dept_name, location) VALUES
    ('Engineering', 'Building A'),
    ('Sales', 'Building B'),
    ('Human Resources', 'Building C'),
    ('Finance', 'Building A');

INSERT INTO employees (first_name, last_name, email, salary, department_id, hire_date) VALUES
    ('John', 'Smith', 'john.smith@co.com', 95000, 1, '2020-01-15'),
    ('Jane', 'Doe', 'jane.doe@co.com', 88000, 1, '2019-06-01'),
    ('Mike', 'Brown', 'mike.brown@co.com', 72000, 2, '2021-03-20'),
    ('Sarah', 'Wilson', 'sarah.wilson@co.com', 105000, 1, '2018-11-10'),
    ('Tom', 'Davis', 'tom.davis@co.com', 68000, 3, '2022-01-05'),
    ('Lisa', 'Anderson', 'lisa.anderson@co.com', 91000, 4, '2020-07-15'),
    ('Chris', 'Taylor', 'chris.taylor@co.com', 78000, 2, '2021-09-01'),
    ('Anna', 'Martin', 'anna.martin@co.com', 85000, 1, '2019-04-20'),
    ('David', 'Lee', 'david.lee@co.com', 62000, 3, '2023-02-10'),
    ('Emily', 'Clark', 'emily.clark@co.com', 97000, 4, '2018-08-01');
```

---

## 3.2 SELECT, INSERT, UPDATE, DELETE Operations

### SELECT — Reading Data

```sql
-- Select all columns
SELECT * FROM employees;

-- Select specific columns
SELECT first_name, last_name, salary FROM employees;

-- With WHERE clause
SELECT first_name, last_name, salary
FROM employees
WHERE salary > 80000;

-- Multiple conditions
SELECT first_name, last_name, salary, department_id
FROM employees
WHERE salary > 70000
  AND department_id = 1
  AND is_active = true;

-- OR conditions
SELECT * FROM employees
WHERE department_id = 1 OR department_id = 2;

-- Using IN
SELECT * FROM employees
WHERE department_id IN (1, 2, 3);

-- Using BETWEEN
SELECT * FROM employees
WHERE salary BETWEEN 70000 AND 100000;

-- Using LIKE and ILIKE
SELECT * FROM employees WHERE last_name LIKE 'S%';       -- Case-sensitive
SELECT * FROM employees WHERE last_name ILIKE 's%';      -- Case-insensitive

-- Ordering
SELECT first_name, last_name, salary
FROM employees
ORDER BY salary DESC, last_name ASC;

-- Pagination with LIMIT and OFFSET
SELECT * FROM employees ORDER BY emp_id LIMIT 5 OFFSET 0;   -- Page 1
SELECT * FROM employees ORDER BY emp_id LIMIT 5 OFFSET 5;   -- Page 2

-- DISTINCT
SELECT DISTINCT department_id FROM employees;

-- Column aliases
SELECT
    first_name || ' ' || last_name AS full_name,
    salary AS annual_salary,
    ROUND(salary / 12, 2) AS monthly_salary
FROM employees;
```

### INSERT — Creating Data

```sql
-- Single row insert
INSERT INTO employees (first_name, last_name, email, salary, department_id)
VALUES ('Peter', 'Parker', 'peter.parker@co.com', 75000, 1);

-- Multi-row insert
INSERT INTO employees (first_name, last_name, email, salary, department_id)
VALUES
    ('Bruce', 'Wayne', 'bruce.wayne@co.com', 120000, 4),
    ('Diana', 'Prince', 'diana.prince@co.com', 110000, 1);

-- INSERT with RETURNING
INSERT INTO employees (first_name, last_name, email, salary, department_id)
VALUES ('Clark', 'Kent', 'clark.kent@co.com', 85000, 2)
RETURNING emp_id, first_name, last_name;

-- INSERT from a SELECT
INSERT INTO employees (first_name, last_name, email, salary, department_id)
SELECT 'New_' || first_name, last_name, 'new_' || email, salary * 0.9, department_id
FROM employees
WHERE department_id = 1;

-- UPSERT (INSERT ... ON CONFLICT)
INSERT INTO employees (emp_id, first_name, last_name, email, salary)
VALUES (1, 'John', 'Smith', 'john.smith@co.com', 100000)
ON CONFLICT (emp_id) DO UPDATE
SET salary = EXCLUDED.salary;

-- ON CONFLICT DO NOTHING
INSERT INTO employees (email, first_name, last_name, salary)
VALUES ('john.smith@co.com', 'John', 'Smith', 95000)
ON CONFLICT (email) DO NOTHING;
```

### UPDATE — Modifying Data

```sql
-- Simple update
UPDATE employees SET salary = 100000 WHERE emp_id = 1;

-- Update multiple columns
UPDATE employees
SET salary = salary * 1.10,
    is_active = true
WHERE department_id = 1;

-- Update with subquery
UPDATE employees
SET salary = (SELECT AVG(salary) FROM employees WHERE department_id = 1)
WHERE emp_id = 5;

-- UPDATE with FROM clause (PostgreSQL extension)
UPDATE employees e
SET salary = e.salary * 1.05
FROM departments d
WHERE e.department_id = d.dept_id
  AND d.dept_name = 'Engineering';

-- UPDATE with RETURNING
UPDATE employees
SET salary = salary * 1.15
WHERE emp_id = 3
RETURNING emp_id, first_name, salary AS new_salary;
```

### DELETE — Removing Data

```sql
-- Delete specific rows
DELETE FROM employees WHERE emp_id = 10;

-- Delete with condition
DELETE FROM employees WHERE is_active = false AND hire_date < '2020-01-01';

-- Delete using subquery
DELETE FROM employees
WHERE department_id IN (SELECT dept_id FROM departments WHERE location = 'Building C');

-- DELETE with RETURNING
DELETE FROM employees WHERE emp_id = 9 RETURNING *;

-- TRUNCATE (much faster for removing all rows)
TRUNCATE TABLE employees;
TRUNCATE TABLE employees RESTART IDENTITY;          -- Reset serial counter
TRUNCATE TABLE employees, emp_projects CASCADE;     -- Cascade to dependent tables
```

> **💡 Oracle DBA Tip:** PostgreSQL's `UPDATE ... FROM` is a powerful extension that Oracle doesn't have in the same form. Oracle uses correlated subqueries or `MERGE` for equivalent operations.

---

## 3.3 Joins

### Visual Representation of Joins

```
Table A: employees          Table B: departments
┌────┬──────────┐          ┌────┬────────────────┐
│ id │  dept_id │          │ id │   dept_name    │
├────┼──────────┤          ├────┼────────────────┤
│  1 │    1     │          │  1 │ Engineering    │
│  2 │    1     │          │  2 │ Sales          │
│  3 │    2     │          │  3 │ HR             │
│  4 │   NULL   │          │  4 │ Finance        │
│  5 │    3     │          │  5 │ Marketing      │ ← No employees
└────┴──────────┘          └────┴────────────────┘
         ↑
     emp_id=4 has
     no department
```

### INNER JOIN

Returns only rows with matching values in both tables:

```sql
SELECT
    e.first_name,
    e.last_name,
    e.salary,
    d.dept_name,
    d.location
FROM employees e
INNER JOIN departments d ON e.department_id = d.dept_id;
```

### LEFT JOIN (LEFT OUTER JOIN)

Returns all rows from the left table, with matching rows from the right table (NULL if no match):

```sql
SELECT
    e.first_name,
    e.last_name,
    d.dept_name
FROM employees e
LEFT JOIN departments d ON e.department_id = d.dept_id;

-- Find employees NOT assigned to any department
SELECT e.first_name, e.last_name
FROM employees e
LEFT JOIN departments d ON e.department_id = d.dept_id
WHERE d.dept_id IS NULL;
```

### RIGHT JOIN (RIGHT OUTER JOIN)

Returns all rows from the right table, with matching rows from the left table:

```sql
SELECT
    e.first_name,
    e.last_name,
    d.dept_name
FROM employees e
RIGHT JOIN departments d ON e.department_id = d.dept_id;

-- Find departments with no employees
SELECT d.dept_name
FROM employees e
RIGHT JOIN departments d ON e.department_id = d.dept_id
WHERE e.emp_id IS NULL;
```

### FULL OUTER JOIN

Returns all rows from both tables, with NULLs where there's no match:

```sql
SELECT
    e.first_name,
    e.last_name,
    d.dept_name
FROM employees e
FULL OUTER JOIN departments d ON e.department_id = d.dept_id;
```

### CROSS JOIN

Returns the Cartesian product of both tables:

```sql
SELECT e.first_name, d.dept_name
FROM employees e
CROSS JOIN departments d;
```

### Self Join

Join a table with itself:

```sql
-- Find employees and their managers
SELECT
    e.first_name || ' ' || e.last_name AS employee,
    m.first_name || ' ' || m.last_name AS manager
FROM employees e
LEFT JOIN employees m ON e.manager_id = m.emp_id;
```

### Multi-Table Join

```sql
SELECT
    e.first_name,
    e.last_name,
    d.dept_name,
    p.project_name,
    ep.role
FROM employees e
JOIN departments d ON e.department_id = d.dept_id
JOIN emp_projects ep ON e.emp_id = ep.emp_id
JOIN projects p ON ep.project_id = p.project_id
WHERE d.dept_name = 'Engineering'
ORDER BY e.last_name;
```

---

## 3.4 Aggregate Functions

### Basic Aggregates

```sql
-- COUNT
SELECT COUNT(*) AS total_employees FROM employees;
SELECT COUNT(DISTINCT department_id) AS dept_count FROM employees;

-- SUM
SELECT SUM(salary) AS total_salary FROM employees;

-- AVG
SELECT ROUND(AVG(salary), 2) AS average_salary FROM employees;

-- MAX / MIN
SELECT MAX(salary) AS highest_salary, MIN(salary) AS lowest_salary FROM employees;

-- Combined
SELECT
    COUNT(*) AS total_emp,
    SUM(salary) AS total_salary,
    ROUND(AVG(salary), 2) AS avg_salary,
    MAX(salary) AS max_salary,
    MIN(salary) AS min_salary
FROM employees;
```

### STRING_AGG (equivalent to Oracle's LISTAGG)

```sql
SELECT
    d.dept_name,
    STRING_AGG(e.first_name, ', ' ORDER BY e.first_name) AS employees_list
FROM employees e
JOIN departments d ON e.department_id = d.dept_id
GROUP BY d.dept_name;
```

### ARRAY_AGG

```sql
SELECT
    department_id,
    ARRAY_AGG(first_name ORDER BY salary DESC) AS emp_names
FROM employees
GROUP BY department_id;
```

---

## 3.5 Grouping and Filtering Data

### GROUP BY

```sql
-- Employees per department
SELECT
    d.dept_name,
    COUNT(*) AS emp_count,
    ROUND(AVG(e.salary), 2) AS avg_salary,
    SUM(e.salary) AS total_salary
FROM employees e
JOIN departments d ON e.department_id = d.dept_id
GROUP BY d.dept_name
ORDER BY emp_count DESC;

-- Group by multiple columns
SELECT
    department_id,
    is_active,
    COUNT(*) AS count,
    AVG(salary) AS avg_sal
FROM employees
GROUP BY department_id, is_active;
```

### HAVING (Filter on aggregated data)

```sql
-- Departments with average salary > 80000
SELECT
    d.dept_name,
    COUNT(*) AS emp_count,
    ROUND(AVG(e.salary), 2) AS avg_salary
FROM employees e
JOIN departments d ON e.department_id = d.dept_id
GROUP BY d.dept_name
HAVING AVG(e.salary) > 80000
ORDER BY avg_salary DESC;
```

### GROUPING SETS, CUBE, ROLLUP

```sql
-- GROUPING SETS — multiple groupings in one query
SELECT
    department_id,
    is_active,
    COUNT(*) AS emp_count,
    SUM(salary) AS total_salary
FROM employees
GROUP BY GROUPING SETS (
    (department_id, is_active),
    (department_id),
    (is_active),
    ()
);

-- ROLLUP — hierarchical grouping
SELECT
    department_id,
    EXTRACT(YEAR FROM hire_date) AS hire_year,
    COUNT(*) AS emp_count,
    SUM(salary) AS total_salary
FROM employees
GROUP BY ROLLUP (department_id, EXTRACT(YEAR FROM hire_date));

-- CUBE — all combinations
SELECT
    department_id,
    is_active,
    COUNT(*) AS emp_count
FROM employees
GROUP BY CUBE (department_id, is_active);
```

---

## 3.6 Common Table Expressions (CTE)

### Basic CTE

```sql
-- Simple CTE
WITH dept_stats AS (
    SELECT
        department_id,
        COUNT(*) AS emp_count,
        AVG(salary) AS avg_salary
    FROM employees
    GROUP BY department_id
)
SELECT
    d.dept_name,
    ds.emp_count,
    ROUND(ds.avg_salary, 2) AS avg_salary
FROM dept_stats ds
JOIN departments d ON ds.department_id = d.dept_id
WHERE ds.avg_salary > 75000;
```

### Multiple CTEs

```sql
WITH
dept_salary AS (
    SELECT department_id, AVG(salary) AS avg_sal
    FROM employees
    GROUP BY department_id
),
high_earners AS (
    SELECT e.*, ds.avg_sal AS dept_avg
    FROM employees e
    JOIN dept_salary ds ON e.department_id = ds.department_id
    WHERE e.salary > ds.avg_sal
)
SELECT
    h.first_name,
    h.last_name,
    h.salary,
    ROUND(h.dept_avg, 2) AS dept_average,
    h.salary - ROUND(h.dept_avg, 2) AS above_avg
FROM high_earners h
ORDER BY above_avg DESC;
```

### Recursive CTE

```sql
-- Organization hierarchy (employee → manager chain)
WITH RECURSIVE org_tree AS (
    -- Base case: Top-level managers (no manager)
    SELECT
        emp_id,
        first_name,
        last_name,
        manager_id,
        1 AS level,
        first_name || ' ' || last_name AS path
    FROM employees
    WHERE manager_id IS NULL

    UNION ALL

    -- Recursive case: Employees with managers
    SELECT
        e.emp_id,
        e.first_name,
        e.last_name,
        e.manager_id,
        ot.level + 1,
        ot.path || ' → ' || e.first_name || ' ' || e.last_name
    FROM employees e
    JOIN org_tree ot ON e.manager_id = ot.emp_id
)
SELECT
    REPEAT('  ', level - 1) || first_name || ' ' || last_name AS employee,
    level,
    path
FROM org_tree
ORDER BY path;
```

### CTE with DML (Writeable CTE)

```sql
-- Archive and delete old employees in one query
WITH archived AS (
    DELETE FROM employees
    WHERE is_active = false AND hire_date < '2019-01-01'
    RETURNING *
)
INSERT INTO employees_archive
SELECT * FROM archived;
```

> **💡 Oracle DBA Tip:** In Oracle 11g and earlier, CTEs were always materialized. PostgreSQL intelligently decides whether to inline or materialize CTEs. Starting from PG 12, you can hint with `MATERIALIZED` or `NOT MATERIALIZED`:
> ```sql
> WITH cte AS MATERIALIZED (SELECT ...) SELECT ...;
> WITH cte AS NOT MATERIALIZED (SELECT ...) SELECT ...;
> ```

---

## 3.7 Constraints

### Primary Key

```sql
-- Single column primary key
CREATE TABLE products (
    product_id SERIAL PRIMARY KEY,
    name VARCHAR(100)
);

-- Composite primary key
CREATE TABLE order_items (
    order_id    INTEGER,
    product_id  INTEGER,
    quantity    INTEGER,
    PRIMARY KEY (order_id, product_id)
);

-- Add primary key to existing table
ALTER TABLE products ADD PRIMARY KEY (product_id);
```

### Foreign Key

```sql
-- Foreign key with actions
CREATE TABLE orders (
    order_id    SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    order_date  DATE DEFAULT CURRENT_DATE,
    CONSTRAINT fk_customer
        FOREIGN KEY (customer_id)
        REFERENCES customers(customer_id)
        ON DELETE CASCADE
        ON UPDATE SET NULL
);
```

| Action | Behavior |
|--------|----------|
| `CASCADE` | Delete/update child rows automatically |
| `SET NULL` | Set foreign key to NULL in child rows |
| `SET DEFAULT` | Set foreign key to default value |
| `RESTRICT` | Prevent delete/update if child rows exist (checked immediately) |
| `NO ACTION` | Similar to RESTRICT but checked at end of transaction (default) |

### UNIQUE Constraint

```sql
CREATE TABLE users (
    user_id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE,
    email VARCHAR(100),
    CONSTRAINT uq_email UNIQUE (email)
);

-- Partial unique index (unique only for active users)
CREATE UNIQUE INDEX idx_active_email ON users(email) WHERE is_active = true;
```

### CHECK Constraint

```sql
CREATE TABLE products (
    product_id  SERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    price       NUMERIC(10,2) CHECK (price > 0),
    quantity    INTEGER CHECK (quantity >= 0),
    category    VARCHAR(20) CHECK (category IN ('Electronics', 'Books', 'Clothing')),
    CONSTRAINT chk_price_qty CHECK (price * quantity < 1000000)
);
```

### NOT NULL Constraint

```sql
CREATE TABLE accounts (
    account_id  SERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    balance     NUMERIC(15,2) NOT NULL DEFAULT 0
);
```

### EXCLUSION Constraint (PostgreSQL-specific)

```sql
-- Prevent overlapping date ranges for the same room
CREATE TABLE room_reservations (
    reservation_id  SERIAL PRIMARY KEY,
    room_id         INTEGER NOT NULL,
    during          DATERANGE NOT NULL,
    EXCLUDE USING gist (room_id WITH =, during WITH &&)
);
```

---

## 3.8 Indexes and Different Index Types

### Index Types in PostgreSQL

| Index Type | Use Case | Operators |
|------------|----------|-----------|
| **B-tree** (default) | Equality and range queries (`=`, `<`, `>`, `BETWEEN`) | Most common |
| **Hash** | Equality queries only (`=`) | Simple lookups |
| **GIN** | Full text search, JSONB, arrays | `@>`, `?`, `&&`, `@@` |
| **GiST** | Geometric, full-text, range types | `<<`, `>>`, `&&`, `@>` |
| **SP-GiST** | Partitioned search trees | Similar to GiST |
| **BRIN** | Large ordered datasets (timestamps, serial IDs) | `<`, `>`, `=` |

### Creating Indexes

```sql
-- B-tree (default)
CREATE INDEX idx_emp_lastname ON employees(last_name);

-- Composite index
CREATE INDEX idx_emp_dept_salary ON employees(department_id, salary);

-- Unique index
CREATE UNIQUE INDEX idx_emp_email ON employees(email);

-- Partial index (index only active employees)
CREATE INDEX idx_active_emp ON employees(department_id)
WHERE is_active = true;

-- Expression index
CREATE INDEX idx_emp_lower_email ON employees(LOWER(email));

-- Covering index (INCLUDE — PG 11+)
CREATE INDEX idx_emp_dept_incl ON employees(department_id)
INCLUDE (first_name, last_name, salary);

-- Hash index
CREATE INDEX idx_emp_email_hash ON employees USING hash(email);

-- GIN index for JSONB
CREATE INDEX idx_emp_metadata ON employees USING gin(metadata);

-- GIN index for full-text search
CREATE INDEX idx_emp_search ON employees USING gin(
    to_tsvector('english', first_name || ' ' || last_name)
);

-- BRIN index (for large time-series tables)
CREATE INDEX idx_logs_created ON server_logs USING brin(created_at)
WITH (pages_per_range = 128);

-- Create index concurrently (no table lock — production-safe)
CREATE INDEX CONCURRENTLY idx_emp_hiredate ON employees(hire_date);
```

### Index Management

```sql
-- List indexes on a table
\di employees*

-- Index usage statistics
SELECT
    indexrelname AS index_name,
    idx_scan AS times_used,
    idx_tup_read AS tuples_read,
    idx_tup_fetch AS tuples_fetched,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size
FROM pg_stat_user_indexes
WHERE relname = 'employees'
ORDER BY idx_scan DESC;

-- Find unused indexes
SELECT
    schemaname || '.' || relname AS table,
    indexrelname AS index,
    idx_scan AS scans,
    pg_size_pretty(pg_relation_size(indexrelid)) AS size
FROM pg_stat_user_indexes
WHERE idx_scan = 0
  AND indexrelname NOT LIKE '%pkey%'
ORDER BY pg_relation_size(indexrelid) DESC;

-- Drop index
DROP INDEX idx_emp_lastname;

-- Drop index concurrently
DROP INDEX CONCURRENTLY idx_emp_lastname;

-- Reindex
REINDEX INDEX idx_emp_lastname;
REINDEX TABLE employees;
REINDEX DATABASE mydb;

-- Reindex concurrently (PG 12+)
REINDEX INDEX CONCURRENTLY idx_emp_lastname;
```

> **💡 Oracle DBA Tip:**
> - Oracle's bitmap indexes → PostgreSQL doesn't have bitmap indexes, but uses "bitmap heap scans" dynamically in query plans
> - Oracle's function-based indexes → PostgreSQL's expression indexes (same concept)
> - Oracle's `INVISIBLE` indexes → PostgreSQL doesn't have this (drop/recreate or use `indisvalid`)
> - Always use `CREATE INDEX CONCURRENTLY` in production to avoid locking the table

---

## 3.9 Window Functions

Window functions perform calculations across a set of rows related to the current row:

```sql
-- ROW_NUMBER, RANK, DENSE_RANK
SELECT
    first_name,
    last_name,
    department_id,
    salary,
    ROW_NUMBER() OVER (ORDER BY salary DESC) AS row_num,
    RANK() OVER (ORDER BY salary DESC) AS rank,
    DENSE_RANK() OVER (ORDER BY salary DESC) AS dense_rank
FROM employees;

-- Per-department ranking
SELECT
    first_name,
    last_name,
    department_id,
    salary,
    RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) AS dept_rank
FROM employees;

-- Running totals
SELECT
    first_name,
    hire_date,
    salary,
    SUM(salary) OVER (ORDER BY hire_date) AS running_total
FROM employees;

-- LAG and LEAD
SELECT
    first_name,
    salary,
    LAG(salary, 1) OVER (ORDER BY salary) AS prev_salary,
    LEAD(salary, 1) OVER (ORDER BY salary) AS next_salary,
    salary - LAG(salary, 1) OVER (ORDER BY salary) AS salary_diff
FROM employees;

-- FIRST_VALUE, LAST_VALUE, NTH_VALUE
SELECT
    first_name,
    department_id,
    salary,
    FIRST_VALUE(first_name) OVER (
        PARTITION BY department_id ORDER BY salary DESC
    ) AS highest_paid_in_dept
FROM employees;
```

---

## 3.10 Chapter Summary

| Topic | Key Takeaway |
|-------|--------------|
| SELECT | PostgreSQL supports `ILIKE`, `LIMIT/OFFSET`, `RETURNING` |
| JOINs | All standard joins supported; `UPDATE ... FROM` is a PG extension |
| Aggregates | `STRING_AGG` is PostgreSQL's equivalent of Oracle's `LISTAGG` |
| CTEs | PostgreSQL can inline CTEs; use `MATERIALIZED` hint when needed |
| Constraints | Exclusion constraints are unique to PostgreSQL |
| Indexes | 6 index types; always use `CREATE INDEX CONCURRENTLY` in production |
| Window Functions | Full support for ROW_NUMBER, RANK, LAG, LEAD, etc. |

---

*Next Chapter: [Chapter 4 — Performance Tuning Basics](./Chapter-04-Performance-Tuning-Basics.md)*
