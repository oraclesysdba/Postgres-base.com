# Chapter 15: PostgreSQL Administration

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 15.1 Daily DBA Checklists

A proactive DBA catches problems before they become outages.

### Daily Checks
1. **Backups:** Verify pgBackRest/pg_dump completed successfully (`pgbackrest info`).
2. **Replication:** Check replication lag (`pg_stat_replication`).
3. **Logs:** Review PostgreSQL logs for FATAL, PANIC, or unusual ERROR entries.
4. **OS Metrics:** Check CPU, Memory, Disk Space (`df -h`, `top`, `free -m`).
5. **Connection Count:** `SELECT count(*) FROM pg_stat_activity;`

### Weekly Checks
1. **Bloat Analysis:** Run bloat estimation queries on tables and indexes.
2. **Vacuum/Analyze:** Ensure Autovacuum is keeping up. Manually vacuum high-churn tables if needed.
3. **Unused Indexes:** Identify and drop unused indexes to save disk space and write overhead.
4. **Security Audits:** Review user roles and permissions (`\du`, `\dp`).

### Monthly Checks
1. **Database Upgrades:** Check for newly released minor versions (security patches).
2. **Disaster Recovery Drill:** Perform a test restore or PITR in a lower environment.
3. **Capacity Planning:** Trend disk and CPU growth over the last 30 days.

---

## 15.2 Managing Connections (Connection Pooling)

PostgreSQL spawns a heavyweight OS process for **every** connection. Hundreds or thousands of idle connections will exhaust server memory and cause high CPU context switching.

> **💡 Oracle DBA Tip:** PostgreSQL does *not* have a built-in Shared Server/MTS or Threaded architecture by default. **You must use an external connection pooler like PgBouncer.**

### PgBouncer

PgBouncer sits between the application and PostgreSQL. The application connects to PgBouncer, which multiplexes thousands of incoming connections onto a small pool of actual PostgreSQL connections.

#### PgBouncer Pooling Modes
1. **Session Pooling (Default):** A server connection is held for the duration of the client connection. Good for long-lived apps.
2. **Transaction Pooling (Recommended):** A server connection is checked out *only* for the duration of a single transaction `BEGIN ... COMMIT`. Maximum scalability.
3. **Statement Pooling:** The most aggressive mode. Server connection is returned after each query. Rarely used because it breaks multi-statement transactions.

#### Basic PgBouncer Configuration (`pgbouncer.ini`)

```ini
[databases]
production_db = host=127.0.0.1 port=5432 dbname=production_db

[pgbouncer]
listen_port = 6432
listen_addr = *
auth_type = scram-sha-256
auth_file = /etc/pgbouncer/userlist.txt
pool_mode = transaction
max_client_conn = 10000        # App can open 10K connections
default_pool_size = 100        # But only 100 hit PostgreSQL
```

---

## 15.3 Table and Index Size Management

Monitoring disk space is crucial. Always measure size *including* indexes and Toast tables.

### Useful Size Queries

```sql
-- Total Database Size
SELECT pg_size_pretty(pg_database_size('production_db'));

-- Top 10 Largest Tables (Including Indexes/Toast)
SELECT 
    schemaname || '.' || relname AS table_name,
    pg_size_pretty(pg_total_relation_size(relid)) AS total_size,
    pg_size_pretty(pg_relation_size(relid)) AS table_size,
    pg_size_pretty(pg_indexes_size(relid)) AS index_size
FROM pg_stat_user_tables
ORDER BY pg_total_relation_size(relid) DESC
LIMIT 10;

-- Size of a specific index
SELECT pg_size_pretty(pg_relation_size('idx_employee_salary'));
```

---

## 15.4 Monitoring System Catalogs

PostgreSQL stores all metadata in the **System Catalogs** (`pg_catalog` schema).

### The Big Four Statistics Views

1. **`pg_stat_activity`**: Shows current connections, their state, and what query they are running right now. (The most used view).
2. **`pg_stat_database`**: Aggregate stats per database (commits, rollbacks, cache hit ratio, deadlocks).
3. **`pg_stat_user_tables`**: Stats per table (seq scans, index scans, live tuples, dead tuples).
4. **`pg_stat_user_indexes`**: Stats per index (number of times the index was used).

### Finding Unused Indexes

Indexes require disk space and slow down INSERT/UPDATE/DELETE. If an index has 0 scans, drop it.

```sql
SELECT
    schemaname || '.' || relname AS table_name,
    indexrelname AS index_name,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size,
    idx_scan AS index_scans
FROM pg_stat_user_indexes
WHERE idx_scan = 0
  AND indexrelname NOT LIKE '%_pkey'     -- Don't drop Primary Keys!
  AND indexrelname NOT LIKE '%_uniq'     -- Don't drop Unique constraints
ORDER BY pg_relation_size(indexrelid) DESC;
```

### Checking Cache Hit Ratio

A healthy PostgreSQL database should serve > 95% of reads from RAM (shared buffers), not disk.

```sql
SELECT 
    datname, 
    blks_hit, 
    blks_read,
    ROUND(blks_hit::numeric / (blks_hit + blks_read) * 100, 2) AS cache_hit_ratio
FROM pg_stat_database
WHERE (blks_hit + blks_read) > 0;
```

---

## 15.5 Handling Locks and Blocking

When an application hangs, it is usually because one transaction is holding a lock and blocking another.

### Finding Blocking Queries

This query finds exactly who is blocking whom, and what SQL they are running.

```sql
SELECT 
    blocked_locks.pid     AS blocked_pid,
    blocked_activity.usename  AS blocked_user,
    blocking_locks.pid     AS blocking_pid,
    blocking_activity.usename AS blocking_user,
    blocked_activity.query    AS blocked_statement,
    blocking_activity.query   AS current_statement_in_blocking_process
FROM  pg_catalog.pg_locks         blocked_locks
JOIN pg_catalog.pg_stat_activity blocked_activity  ON blocked_activity.pid = blocked_locks.pid
JOIN pg_catalog.pg_locks         blocking_locks 
    ON blocking_locks.locktype = blocked_locks.locktype
    AND blocking_locks.database IS NOT DISTINCT FROM blocked_locks.database
    AND blocking_locks.relation IS NOT DISTINCT FROM blocked_locks.relation
    AND blocking_locks.page IS NOT DISTINCT FROM blocked_locks.page
    AND blocking_locks.tuple IS NOT DISTINCT FROM blocked_locks.tuple
    AND blocking_locks.virtualxid IS NOT DISTINCT FROM blocked_locks.virtualxid
    AND blocking_locks.transactionid IS NOT DISTINCT FROM blocked_locks.transactionid
    AND blocking_locks.classid IS NOT DISTINCT FROM blocked_locks.classid
    AND blocking_locks.objid IS NOT DISTINCT FROM blocked_locks.objid
    AND blocking_locks.objsubid IS NOT DISTINCT FROM blocked_locks.objsubid
    AND blocking_locks.pid != blocked_locks.pid
JOIN pg_catalog.pg_stat_activity blocking_activity ON blocking_activity.pid = blocking_locks.pid
WHERE NOT blocked_locks.granted;
```

### Killing Queries and Connections

If a query is causing a massive issue (e.g., blocking updates for minutes), you must terminate it.

```sql
-- 1. Cancel the query gracefully (Sends SIGINT to the process)
-- The connection remains open, transaction rolls back.
SELECT pg_cancel_backend(12345);  -- Where 12345 is the PID from pg_stat_activity

-- 2. Terminate the connection brutally (Sends SIGTERM)
-- The connection is killed completely.
SELECT pg_terminate_backend(12345);

-- Kill ALL connections to a specific database (e.g., before dropping it)
SELECT pg_terminate_backend(pid) 
FROM pg_stat_activity 
WHERE datname = 'production_db' AND pid <> pg_backend_pid();
```

---

## 15.6 Log File Management

By default, PostgreSQL logs to `stderr` or `syslog`.

```ini
# postgresql.conf
logging_collector = on
log_directory = 'log'                 # Within $PGDATA
log_filename = 'postgresql-%a.log'    # Overwrites same file each week (e.g., Mon, Tue)
log_truncate_on_rotation = on
log_rotation_age = 1d
log_rotation_size = 0                 # Rotate by time, not size

log_min_duration_statement = 1000     # Log queries taking > 1 second (1000ms)
log_connections = on                  # Log successful logins
log_disconnections = on
log_lock_waits = on                   # Log if a lock wait lasts > deadlock_timeout
```

## 15.7 Chapter Summary

| Administration Task | Metric/View/Tool | Threshold/Target |
|---------------------|------------------|------------------|
| Connection Management| PgBouncer | `max_connections` < 500, Use transaction pooling |
| Cache Hit Ratio | `pg_stat_database` | > 95% |
| Current Queries | `pg_stat_activity` | Monitor long-running `state='active'` |
| Blockers | `pg_locks` join `pg_stat_activity`| Kill pid blocking critical systems |
| Unused Indexes | `idx_scan = 0` | Drop unused (excluding PKs) |
| Kill Query | `pg_cancel_backend(pid)` | Use `pg_terminate_backend` as last resort |

---

*Next Chapter: [Chapter 16 — Migration](./Chapter-16-Migration.md)*
