# Chapter 14: Partitioning

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 14.1 Introduction to Partitioning

Partitioning splits large tables into smaller, more manageable pieces called **partitions**. This provides significant performance benefits for very large datasets (typically over 100GB or tables with millions of rows).

### Benefits of Partitioning

1. **Query Performance:** Query planner can skip irrelevant partitions (`Partition Pruning`).
2. **Maintenance:** `VACUUM`, `ANALYZE`, and `REINDEX` can run on individual partitions.
3. **Data Lifecycle:** Dropping old data (`DROP TABLE partition_2020`) is instantaneous, whereas `DELETE FROM table WHERE year = 2020` takes hours and causes massive bloat.
4. **Storage Tiering:** Older partitions can be moved to cheaper, slower disk tablespaces.

> **💡 Oracle DBA Tip:** PostgreSQL 10 introduced **Declarative Partitioning**, which is very similar to Oracle's native partitioning. Previously, PostgreSQL used inheritance and trigger-based partitioning, which was slow and complex. Always use Declarative Partitioning in modern PostgreSQL.

## 14.2 Types of Partitioning

PostgreSQL supports three physical partitioning methods:

1. **Range Partitioning:** Data is mapped based on ranges (e.g., dates/times, numeric ranges).
   - *Example: A partition for each month of sales data.*
2. **List Partitioning:** Data is mapped based on specific key values.
   - *Example: A partition for each country (`US`, `UK`, `IN`).*
3. **Hash Partitioning:** Data is divided evenly based on the hash of a key.
   - *Example: Sharding a massive unstructured `logs` table across 16 partitions.*

### Multi-Level Partitioning
You can combine these methods (e.g., Range partition by `year`, then List sub-partition by `region`).

## 14.3 Implementing Range Partitioning (Dates)

This is the most common use case (e.g., partitioning logs or sales by month).

### Step 1: Create the Parent Table
The parent table does not contain data itself. It defines the structure.

```sql
-- Create the partitioned parent table
CREATE TABLE sales (
    sale_id BIGSERIAL,
    sale_date DATE NOT NULL,
    amount NUMERIC(10, 2),
    region VARCHAR(10)
) PARTITION BY RANGE (sale_date);

-- Note: The partition key (sale_date) MUST be included in any Primary Key
-- If you need sale_id as PK, you must make a composite PK: (sale_id, sale_date)
```

### Step 2: Create the Partitions
Each partition is a regular physical table that inherits from the parent.

```sql
-- Create partition for Q1 2024
CREATE TABLE sales_2024_q1 PARTITION OF sales
    FOR VALUES FROM ('2024-01-01') TO ('2024-04-01');

-- Create partition for Q2 2024
CREATE TABLE sales_2024_q2 PARTITION OF sales
    FOR VALUES FROM ('2024-04-01') TO ('2024-07-01');

-- Create a Default Partition (Optional, but recommended)
-- Catches any data that doesn't fit in defined partitions
CREATE TABLE sales_default PARTITION OF sales DEFAULT;
```

### Step 3: Insert Data
You insert data into the **parent** table (`sales`). PostgreSQL automatically routes it to the correct partition.

```sql
INSERT INTO sales (sale_date, amount, region) VALUES ('2024-02-15', 100.00, 'US'); -- Goes to sales_2024_q1
INSERT INTO sales (sale_date, amount, region) VALUES ('2024-05-10', 250.00, 'EU'); -- Goes to sales_2024_q2
INSERT INTO sales (sale_date, amount, region) VALUES ('2023-12-01', 50.00, 'AP');  -- Goes to sales_default
```

## 14.4 Implementing List Partitioning

### Step 1: Create the Parent Table
```sql
CREATE TABLE customers (
    customer_id BIGSERIAL,
    country_code VARCHAR(2) NOT NULL,
    name VARCHAR(100)
) PARTITION BY LIST (country_code);
```

### Step 2: Create the Partitions
```sql
CREATE TABLE customers_us PARTITION OF customers 
    FOR VALUES IN ('US');

CREATE TABLE customers_eu PARTITION OF customers 
    FOR VALUES IN ('UK', 'DE', 'FR');

CREATE TABLE customers_asia PARTITION OF customers 
    FOR VALUES IN ('IN', 'JP', 'CN');

CREATE TABLE customers_other PARTITION OF customers DEFAULT;
```

## 14.5 Implementing Hash Partitioning

Useful when you want to distribute data evenly, like for distributed scale-out architectures or splitting extremely large un-indexable tables to parallelize scanning.

```sql
-- Parent table
CREATE TABLE server_logs (
    log_id UUID,
    event_payload JSONB
) PARTITION BY HASH (log_id);

-- Create 4 partitions (modulus 4, remainder 0 to 3)
CREATE TABLE server_logs_0 PARTITION OF server_logs FOR VALUES WITH (MODULUS 4, REMAINDER 0);
CREATE TABLE server_logs_1 PARTITION OF server_logs FOR VALUES WITH (MODULUS 4, REMAINDER 1);
CREATE TABLE server_logs_2 PARTITION OF server_logs FOR VALUES WITH (MODULUS 4, REMAINDER 2);
CREATE TABLE server_logs_3 PARTITION OF server_logs FOR VALUES WITH (MODULUS 4, REMAINDER 3);
```

## 14.6 Partition Pruning

Partition pruning is the mechanism where the Query Planner excludes partitions that don't match the query's `WHERE` clause. This is the primary performance benefit of partitioning.

In `postgresql.conf`:
```ini
enable_partition_pruning = on  # (Default is ON in modern PostgreSQL)
```

```sql
-- EXPLAIN analyze to prove pruning works:
EXPLAIN ANALYZE 
SELECT * FROM sales WHERE sale_date = '2024-02-15';

/* Output snippet:
Append
  -> Seq Scan on sales_2024_q1
       Filter: (sale_date = '2024-02-15'::date)
*/
-- Observe that sales_2024_q2 and sales_default are NOT scanned.
```

## 14.7 Managing Partitions (Maintenance)

### Dropping Old Data
The absolute fastest way to delete millions of rows.

```sql
-- Retiring Q1 data (Instantaneous)
-- This physically removes the file on disk. No VACUUM required.
DROP TABLE sales_2024_q1;
```

### Detaching Partitions
If you want to archive data but keep it accessible outside the main table hierarchy:

```sql
-- Remove it from the `sales` hierarchy, but the table remains as an independent table
ALTER TABLE sales DETACH PARTITION sales_2024_q1;

-- Later, you can drop it, or pg_dump it and then drop it.
```

### Attaching Partitions
Useful when loading massive amounts of historical data without locking the live parent table.

```sql
-- 1. Create a standalone table matching the parent's schema
CREATE TABLE new_q3_sales (LIKE sales INCLUDING ALL);

-- 2. Load data into it via COPY (fast)
\copy new_q3_sales FROM 'q3_data.csv' WITH CSV

-- 3. Add constraint matching the target partition bounds (vital for fast attachment)
ALTER TABLE new_q3_sales ADD CONSTRAINT q3_check 
    CHECK (sale_date >= '2024-07-01' AND sale_date < '2024-10-01');

-- 4. Attach it (Near instant because the CHECK constraint guarantees data validity)
ALTER TABLE sales ATTACH PARTITION new_q3_sales 
    FOR VALUES FROM ('2024-07-01') TO ('2024-10-01');

-- 5. Drop the redundancy constraint
ALTER TABLE sales_2024_q3 DROP CONSTRAINT q3_check;
```

## 14.8 Best Practices & Limitations

1. **Don't create too many partitions:** Hundreds or thousands of partitions will severely slow down the query planner. A good rule of thumb is between 10 and 100 partitions.
2. **Primary/Unique Keys:** A unique constraint on a partitioned table must include the partition key columns. (You cannot have a global UUID primary key on a time-partitioned table unless the time column is part of the PK).
3. **`pg_partman` Extension:** For time-series data, it's tedious to manually run `CREATE TABLE sales_2024_11` every month. The `pg_partman` extension automates partition creation and rotation using cron jobs.
4. **Global Indexes:** PostgreSQL 17 does *not* support global indexes. Every index created on the parent table creates individual physical indexes on the partitions.

## 14.9 Chapter Summary

| Partitioning Method | Use Case | Example Key |
|---------------------|----------|-------------|
| **RANGE** | Time-series, analytics, log retention | `created_at` (Date/Timestamp) |
| **LIST** | Multi-tenant apps, geographic data | `tenant_id` or `country_code` |
| **HASH** | Pure data distribution, large unstructured tables | `uuid` |

---

*Next Chapter: [Chapter 15 — PostgreSQL Administration](./Chapter-15-PostgreSQL-Administration.md)*
