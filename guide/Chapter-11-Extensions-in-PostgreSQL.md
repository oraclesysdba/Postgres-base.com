# Chapter 11: Extensions in PostgreSQL

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 11.1 Introduction to PostgreSQL Extensions

One of PostgreSQL's most powerful features is its **extensibility**. Unlike many other relational databases where core functionality is locked by the vendor, PostgreSQL allows developers to write extensions that integrate deeply into the database engine. 

Extensions can add:
- New data types
- New functions and operators
- New index types
- Procedural languages (like Python, Perl, or V8 JavaScript)
- Background workers
- Foreign Data Wrappers (FDWs)

> **💡 Oracle DBA Tip:** In Oracle, adding new functionality like spatial data processing or advanced analytics often requires purchasing expensive add-on packs (e.g., Oracle Spatial, Oracle Advanced Analytics). In PostgreSQL, you simply install an open-source extension (e.g., PostGIS) for free.

## 11.2 Managing Extensions

Extensions are installed at the **database level**, not the cluster level (though the binary files must be installed on the server first).

### Finding Available Extensions

```sql
-- List extensions available to be installed on the server
SELECT name, default_version, installed_version, comment 
FROM pg_available_extensions
ORDER BY name;

-- View detailed information about an available extension
SELECT * FROM pg_available_extension_versions WHERE name = 'pg_stat_statements';
```

### Installing an Extension

To install an extension, the underlying OS package must be present. Some extensions are bundled with the `postgresql-contrib` package.

```bash
# Example: Installing PostgreSQL 17 contrib modules (Linux)
sudo dnf install postgresql17-contrib   # RHEL/Rocky
sudo apt-get install postgresql-contrib-17 # Ubuntu/Debian
```

Once the binaries are installed on the OS, you create the extension inside the database:

```sql
-- Connect to the target database
\c production_db

-- Install the extension
CREATE EXTENSION pg_stat_statements;

-- Check installed extensions
\dx
-- Or query pg_extension
SELECT extname, extversion FROM pg_extension;
```

### Upgrading an Extension

When you upgrade PostgreSQL or the OS package provides a newer version of the extension:

```sql
-- See if an update is available
SELECT name, default_version, installed_version 
FROM pg_available_extensions 
WHERE installed_version IS NOT NULL AND default_version <> installed_version;

-- Upgrade the extension to the default version
ALTER EXTENSION pg_stat_statements UPDATE;

-- Upgrade to a specific version
ALTER EXTENSION pg_stat_statements UPDATE TO '1.10';
```

### Removing an Extension

```sql
-- Drop the extension
DROP EXTENSION pg_stat_statements;

-- Drop extension and any objects that depend on it
DROP EXTENSION IF EXISTS pg_stat_statements CASCADE;
```

## 11.3 Important Built-in Extensions

Certain extensions are critical for database administration and are part of the `postgresql-contrib` package.

### 11.3.1 pg_stat_statements

This is arguably the **most important** extension for a DBA. It records execution statistics of all SQL statements executed by the server, providing data for performance tuning.

**Configuration requirements:**
Because `pg_stat_statements` requires shared memory, it must be loaded at server startup via `shared_preload_libraries`.

```ini
# postgresql.conf
shared_preload_libraries = 'pg_stat_statements'
pg_stat_statements.max = 10000          # Max queries tracked
pg_stat_statements.track = all          # Track top-level and nested queries
pg_stat_statements.track_utility = off  # Ignore DDL/utility commands
```

**Restart the server, then create the extension:**
```sql
CREATE EXTENSION pg_stat_statements;
```

**Usage Examples:**

```sql
-- View top queries by total execution time (The "Slow Query Log")
SELECT 
    query, 
    calls, 
    total_exec_time / 1000 AS total_sec, 
    min_exec_time, 
    max_exec_time, 
    mean_exec_time, 
    rows
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 10;

-- Reset statistics (useful after tuning or deployment)
SELECT pg_stat_statements_reset();
```

### 11.3.2 postgres_fdw (Foreign Data Wrapper)

Allows you to access tables stored in remote PostgreSQL servers as if they were local tables. 

> **💡 Oracle DBA Tip:** This is the exact equivalent of Oracle's **Database Links (DB Links)**.

```sql
-- 1. Install extension
CREATE EXTENSION postgres_fdw;

-- 2. Create the remote server definition
CREATE SERVER remote_pg_server
    FOREIGN DATA WRAPPER postgres_fdw
    OPTIONS (host '10.0.1.50', port '5432', dbname 'remote_db');

-- 3. Create user mapping (Map local user to remote user)
CREATE USER MAPPING FOR local_app_user
    SERVER remote_pg_server
    OPTIONS (user 'remote_user', password 'secret123');

-- 4. Import the schema or specific tables
IMPORT FOREIGN SCHEMA public LIMIT TO (employees, departments)
    FROM SERVER remote_pg_server INTO public;

-- 5. Query the remote table
SELECT * FROM employees WHERE department_id = 5;
```

### 11.3.3 auto_explain

Automatically logs execution plans of slow queries, without requiring you to run `EXPLAIN ANALYZE` manually.

```ini
# postgresql.conf
shared_preload_libraries = 'auto_explain'
auto_explain.log_min_duration = '2s'     # Log queries taking > 2 seconds
auto_explain.log_analyze = on            # Include actual actual execution times
auto_explain.log_buffers = on            # Include buffer usage
auto_explain.log_nested_statements = on  # Include statements inside functions
```

### 11.3.4 pg_repack

Covered in Chapter 7. Rebuilds tables and indexes online without exclusive locks to remove bloat. Not part of `contrib`, requires separate installation.

## 11.4 Third-Party Extensions (Ecosystem)

PostgreSQL has a vast ecosystem. Here are the most prominent third-party extensions:

### 1. PostGIS (Spatial Database)
The industry standard for Geographic Information Systems (GIS). Adds support for geographic objects, spatial indexes (GiST), and hundreds of spatial functions.

### 2. TimescaleDB (Time-Series)
Transforms PostgreSQL into a scalable time-series database. Ideal for IoT, metrics, and event data. Provides automatic partitioning (hyper-tables) and columnar compression.

### 3. Citus (Distributed SQL)
Transforms PostgreSQL into a distributed database, sharding data across multiple nodes for horizontal scalability. (Now open-sourced by Microsoft).

### 4. pgvector (Vector Database / AI)
Adds vector similarity search capabilities to PostgreSQL. Crucial for modern AI/LLM applications building RAG (Retrieval-Augmented Generation) architectures.

```sql
-- Installing pgvector
CREATE EXTENSION vector;
CREATE TABLE items (id bigserial PRIMARY KEY, embedding vector(3));
INSERT INTO items (embedding) VALUES ('[1,2,3]'), ('[4,5,6]');
-- Find nearest neighbors (Cosine distance)
SELECT * FROM items ORDER BY embedding <=> '[3,1,2]' LIMIT 5;
```

## 11.5 Chapter Summary

| Extension | Purpose | Type | Oracle Equivalent |
|-----------|---------|------|-------------------|
| `pg_stat_statements` | Query performance monitoring | Built-in (Contrib) | AWR / V$SQL |
| `postgres_fdw` | Query remote PostgreSQL DBs | Built-in (Contrib) | Database Links |
| `auto_explain` | Automatically log execution plans | Built-in (Contrib) | SQL Trace / tkprof |
| `PostGIS` | Spatial data / GIS | Third-party | Oracle Spatial |
| `TimescaleDB` | Time-series data | Third-party | No direct equivalent |

---

*Next Chapter: [Chapter 12 — High Availability and Replication](./Chapter-12-High-Availability-and-Replication.md)*
