# Chapter 6: PostgreSQL Architecture

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 6.1 Detailed Explanation of PostgreSQL Architecture

PostgreSQL uses a **multi-process architecture** (not multi-threaded) with a main postmaster process that forks child processes for each client connection.

### Complete Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────────┐
│                        CLIENT APPLICATIONS                            │
│      psql    pgAdmin    Application (JDBC/ODBC/libpq)                │
└──────────┬──────────┬──────────┬─────────────────────────────────────┘
           │          │          │
           ▼          ▼          ▼
┌─────────────────────────────────────────────────────────────────────┐
│                       POSTMASTER (Main Process)                      │
│                       PID: 1234                                      │
│  • Listens on port 5432                                             │
│  • Forks backend processes for each connection                      │
│  • Manages shared memory initialization                             │
│  • Spawns and supervises background workers                         │
└────────────────────────────┬────────────────────────────────────────┘
                             │
          ┌──────────────────┴───────────────────────────┐
          │                                              │
          ▼                                              ▼
┌──────────────────────────┐     ┌──────────────────────────────────┐
│   BACKEND PROCESSES       │     │   BACKGROUND PROCESSES            │
│   (Per Connection)        │     │   (System Workers)                │
│                           │     │                                   │
│  ┌──────────────────┐    │     │  ┌──────────────────────┐        │
│  │ Backend 1 (PID)  │    │     │  │ Background Writer    │        │
│  │ user=app_user    │    │     │  │ (bgwriter)           │        │
│  │ db=production    │    │     │  ├──────────────────────┤        │
│  ├──────────────────┤    │     │  │ WAL Writer           │        │
│  │ Backend 2 (PID)  │    │     │  │ (walwriter)          │        │
│  │ user=admin       │    │     │  ├──────────────────────┤        │
│  │ db=production    │    │     │  │ Checkpointer         │        │
│  ├──────────────────┤    │     │  │                      │        │
│  │ Backend 3 (PID)  │    │     │  ├──────────────────────┤        │
│  │ user=report_user │    │     │  │ Autovacuum Launcher  │        │
│  │ db=analytics     │    │     │  │  └─ Autovacuum       │        │
│  └──────────────────┘    │     │  │     Workers (1..N)   │        │
│                           │     │  ├──────────────────────┤        │
│  Each backend has:       │     │  │ Stats Collector      │        │
│  • Parser                │     │  ├──────────────────────┤        │
│  • Planner/Optimizer     │     │  │ Logical Replication  │        │
│  • Executor              │     │  │ Launcher             │        │
│  • Private memory        │     │  ├──────────────────────┤        │
│    (work_mem, temp_buf)  │     │  │ WAL Archiver         │        │
│                           │     │  ├──────────────────────┤        │
└──────────────────────────┘     │  │ WAL Sender           │        │
                                  │  │ (for replication)    │        │
                                  │  ├──────────────────────┤        │
                                  │  │ WAL Receiver         │        │
                                  │  │ (on standby)         │        │
                                  │  └──────────────────────┘        │
                                  └──────────────────────────────────┘
                                          │
                                          ▼
┌─────────────────────────────────────────────────────────────────────┐
│                       SHARED MEMORY                                  │
│                                                                      │
│  ┌─────────────────────┐  ┌───────────────┐  ┌──────────────────┐  │
│  │   Shared Buffers    │  │  WAL Buffers  │  │  Lock Tables     │  │
│  │   (Data Cache)      │  │               │  │                  │  │
│  │   25% of RAM        │  │  Auto-sized   │  │  Locks per       │  │
│  │                     │  │  or 64MB      │  │  transaction     │  │
│  └──────────┬──────────┘  └───────┬───────┘  └──────────────────┘  │
│             │                     │                                  │
│  ┌──────────┴──────────┐  ┌──────┴────────┐  ┌──────────────────┐  │
│  │   CLOG Buffers      │  │ Proc Array    │  │  Shared          │  │
│  │   (Commit Log)      │  │ (Active       │  │  Invalidation    │  │
│  │                     │  │  Sessions)    │  │  Queue           │  │
│  └─────────────────────┘  └───────────────┘  └──────────────────┘  │
└──────────────────────────────┬──────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────┐
│                          DISK STORAGE                                │
│                                                                      │
│  $PGDATA/                                                           │
│  ├── base/              → Database files (heap, index, toast)       │
│  │   ├── 1/             → template1 database                       │
│  │   ├── 12345/         → Database OID directory                    │
│  │   │   ├── 16384      → Table/index file (relation OID)          │
│  │   │   ├── 16384.1    → Fork (if > 1GB, segments)                │
│  │   │   └── 16384_fsm  → Free Space Map                           │
│  │   └── 12346/         → Another database                         │
│  ├── global/            → Cluster-wide tables (pg_database, etc.)  │
│  ├── pg_wal/            → WAL files (16MB each)                     │
│  ├── pg_xact/           → Transaction commit status (CLOG)         │
│  ├── pg_stat/           → Statistics collector data                 │
│  ├── pg_tblspc/         → Tablespace symlinks                      │
│  ├── pg_multixact/      → Multi-transaction status                 │
│  └── pg_notify/         → LISTEN/NOTIFY data                       │
└─────────────────────────────────────────────────────────────────────┘
```

> **💡 Oracle DBA Comparison:**
> | PostgreSQL | Oracle |
> |------------|--------|
> | Postmaster | Listener + PMON |
> | Backend process | Server process (dedicated mode) |
> | Shared buffers | Buffer cache (SGA) |
> | WAL buffers | Redo log buffer |
> | WAL files (pg_wal/) | Online redo logs |
> | CLOG | Undo tablespace (for visibility) |
> | Checkpointer | CKPT process |
> | Background writer | DBWR process |
> | WAL writer | LGWR process |
> | Autovacuum | No direct equivalent (UNDO + Segment Advisor) |
> | WAL Archiver | ARCH process |

---

## 6.2 Process Architecture

### Viewing PostgreSQL Processes

```bash
# View all PostgreSQL processes on Linux
ps aux | grep postgres

# Typical output:
# postgres  1234  postmaster -D /var/lib/pgsql/17/data
# postgres  1236  checkpointer
# postgres  1237  background writer
# postgres  1238  walwriter
# postgres  1239  autovacuum launcher
# postgres  1240  stats collector
# postgres  1241  logical replication launcher
# postgres  5678  postgres: app_user production [local] idle
# postgres  5679  postgres: report_user analytics 10.0.1.5(54321) SELECT
```

### Process Details

| Process | Description | Oracle Equivalent |
|---------|-------------|-------------------|
| **Postmaster** | Parent process; listens for connections, forks backends | Listener + PMON |
| **Backend** | One per client connection; executes queries | Server Process |
| **Background Writer** | Writes dirty buffers to disk in the background | DBWR |
| **WAL Writer** | Flushes WAL buffers to disk periodically | LGWR |
| **Checkpointer** | Performs checkpoints (flushes all dirty buffers) | CKPT |
| **Autovacuum Launcher** | Manages autovacuum workers | — |
| **Autovacuum Worker** | Performs automatic VACUUM and ANALYZE | — |
| **Stats Collector** | Collects usage statistics (replaced by shared memory in PG 15+) | — |
| **WAL Archiver** | Archives completed WAL segments | ARCH |
| **WAL Sender** | Sends WAL to standby servers | — |
| **WAL Receiver** | Receives WAL on standby servers | MRP (Managed Recovery Process) |
| **Logical Replication Launcher** | Manages logical replication workers | — |

### Monitoring Processes from SQL

```sql
-- View active sessions (like Oracle's v$session)
SELECT
    pid,
    usename,
    datname,
    client_addr,
    state,
    query_start,
    NOW() - query_start AS duration,
    LEFT(query, 80) AS query
FROM pg_stat_activity
WHERE state != 'idle'
ORDER BY query_start;

-- View backend types
SELECT
    pid,
    backend_type,
    state,
    query
FROM pg_stat_activity
ORDER BY backend_type;
```

---

## 6.3 Memory Structure

### Shared Memory Components

#### 1. Shared Buffers

The **shared buffer pool** is PostgreSQL's main data cache. When a backend needs a page, it first checks the shared buffers before reading from disk.

```sql
-- View shared buffer usage
SELECT
    c.relname,
    COUNT(*) AS buffers,
    pg_size_pretty(COUNT(*) * 8192) AS buffer_size,
    ROUND(100.0 * COUNT(*) / (SELECT setting::int FROM pg_settings WHERE name = 'shared_buffers'), 2) AS pct_of_cache
FROM pg_buffercache b
JOIN pg_class c ON b.relfilenode = c.relfilenode
WHERE c.relname NOT LIKE 'pg_%'
GROUP BY c.relname
ORDER BY buffers DESC
LIMIT 20;
-- Requires: CREATE EXTENSION pg_buffercache;

-- Check shared buffer hit ratio (should be > 99%)
SELECT
    SUM(blks_hit) AS cache_hits,
    SUM(blks_read) AS disk_reads,
    ROUND(100.0 * SUM(blks_hit) / NULLIF(SUM(blks_hit) + SUM(blks_read), 0), 2) AS hit_ratio
FROM pg_stat_database;
```

#### 2. WAL Buffers

Temporary storage for WAL records before they are written to disk.

#### 3. CLOG (Commit Log)

Tracks the commit status of every transaction:
- `IN_PROGRESS`, `COMMITTED`, `ABORTED`, `SUB_COMMITTED`

### Per-Process (Private) Memory

Each backend process has its own private memory:

| Component | Parameter | Purpose |
|-----------|-----------|---------|
| Work Memory | `work_mem` | Sorting, hashing, bitmap operations |
| Maintenance Memory | `maintenance_work_mem` | VACUUM, CREATE INDEX, ALTER TABLE |
| Temp Buffers | `temp_buffers` | Temporary table access |
| Catalog Cache | — (automatic) | Cached system catalog information |
| Plan Cache | — (automatic) | Cached query plans (prepared statements) |

---

## 6.4 WAL (Write-Ahead Logging)

WAL is PostgreSQL's mechanism for ensuring **data integrity** and enabling **crash recovery**, **replication**, and **PITR**.

### How WAL Works

```
┌──────────────────────────────────────────────────────────────┐
│                        WAL Flow                               │
│                                                               │
│   1. Backend modifies data page in shared buffers            │
│      ↓                                                        │
│   2. WAL record written to WAL buffer                        │
│      ↓                                                        │
│   3. On COMMIT: WAL writer flushes WAL buffer to pg_wal/     │
│      ↓                                                        │
│   4. COMMIT acknowledged to client                           │
│      ↓                                                        │
│   5. Modified pages written to disk later (by bgwriter       │
│      or checkpointer)                                         │
│                                                               │
│   Recovery: Replay WAL records to bring data files to a      │
│   consistent state                                            │
│                                                               │
│   Timeline: WAL File → Archive (backup) → Standby            │
└──────────────────────────────────────────────────────────────┘
```

### WAL Files

```bash
# WAL files are in $PGDATA/pg_wal/
ls -la $PGDATA/pg_wal/

# Each WAL file is 16MB by default
# Format: 000000010000000000000001
#          ^^^^^^^^                  Timeline ID
#                  ^^^^^^^^          Log Segment (high 32 bits)
#                          ^^^^^^^^  Log Segment (low 32 bits)
```

### WAL-Related Queries

```sql
-- Current WAL position
SELECT pg_current_wal_lsn();

-- Current WAL insert position
SELECT pg_current_wal_insert_lsn();

-- WAL file name from LSN
SELECT pg_walfile_name(pg_current_wal_lsn());

-- WAL statistics
SELECT * FROM pg_stat_wal;

-- Archive status
SELECT * FROM pg_stat_archiver;

-- Check WAL generation rate
SELECT
    pg_wal_lsn_diff(pg_current_wal_lsn(), '0/0') AS total_wal_bytes,
    pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), '0/0')) AS total_wal
FROM pg_stat_activity
LIMIT 1;
```

> **💡 Oracle DBA Tip:** WAL in PostgreSQL is equivalent to Oracle's **Redo Logs**. The key difference is that PostgreSQL uses sequential WAL files (named numerically) while Oracle uses a fixed number of redo log groups that cycle. Both ensure crash recovery by writing changes to the log before the data files.

---

## 6.5 Background Processes

### Background Writer (bgwriter)

Periodically writes dirty buffers from shared buffers to disk to reduce the workload on the checkpointer.

```sql
-- Monitor background writer
SELECT * FROM pg_stat_bgwriter;

-- Key columns:
-- checkpoints_timed    → Scheduled checkpoints
-- checkpoints_req      → Requested (forced) checkpoints
-- buffers_checkpoint   → Buffers written by checkpointer
-- buffers_clean        → Buffers written by background writer
-- buffers_backend      → Buffers written by backends (BAD — should be low)
-- maxwritten_clean     → Times bgwriter stopped due to bgwriter_lru_maxpages
```

### Relevant Parameters

```ini
# Background Writer
bgwriter_delay = 200ms             # Time between rounds
bgwriter_lru_maxpages = 100        # Max pages to write per round
bgwriter_lru_multiplier = 2.0      # Multiplier for estimated need

# If buffers_backend is high, increase these parameters
```

---

## 6.6 Buffer Management

### Page Structure

PostgreSQL stores data in fixed-size **pages** (also called blocks), each **8KB** by default:

```
┌──────────────────────────────────────────┐
│              Page Header (24 bytes)       │
│  ┌─────────────────────────────────────┐ │
│  │ pd_lsn (WAL position of last mod)  │ │
│  │ pd_checksum (page-level checksum)  │ │
│  │ pd_lower (start of free space)     │ │
│  │ pd_upper (end of free space)       │ │
│  │ pd_special (index-specific data)   │ │
│  └─────────────────────────────────────┘ │
├──────────────────────────────────────────┤
│           Item Pointers (Line Pointers)  │
│  [ptr1][ptr2][ptr3]...                   │
│           ↓                               │
│         (grows downward)                  │
├────────── FREE SPACE ────────────────────┤
│         (grows upward)                    │
│           ↑                               │
│           Tuple Data (Rows)              │
│  ┌────────────────────────────────────┐  │
│  │ Tuple Header (23 bytes)           │  │
│  │  • xmin (insert transaction ID)   │  │
│  │  • xmax (delete transaction ID)   │  │
│  │  • ctid (physical location)       │  │
│  │  • infomask (status flags)        │  │
│  ├────────────────────────────────────┤  │
│  │ Tuple Data (actual row data)      │  │
│  └────────────────────────────────────┘  │
│  ┌────────────────────────────────────┐  │
│  │ Another Tuple...                  │  │
│  └────────────────────────────────────┘  │
├──────────────────────────────────────────┤
│              Special Space               │
│  (Used by index pages)                   │
└──────────────────────────────────────────┘
```

### MVCC in Buffer Management

```
Transaction 100: INSERT INTO emp VALUES (1, 'John')
→ Creates tuple with xmin=100, xmax=0

Transaction 200: UPDATE emp SET name='Jane' WHERE id=1
→ Old tuple: xmin=100, xmax=200 (marked as expired)
→ New tuple: xmin=200, xmax=0 (new version)

Transaction 300: SELECT * FROM emp WHERE id=1
→ Sees tuple with xmin=200 (if transaction 200 committed)
→ Old tuple (xmin=100) is now "dead" — cleaned by VACUUM
```

---

## 6.7 Checkpoints and WAL Writer

### Checkpoint Process

A checkpoint ensures all dirty pages in shared buffers are written to disk, creating a known recovery point.

```
┌───────────────────────────────────────────────────────────┐
│                    Checkpoint Process                      │
│                                                           │
│  1. Write all dirty buffers from shared_buffers to disk   │
│  2. Flush all pending WAL to disk                         │
│  3. Update checkpoint record in pg_control                │
│  4. Recycle old WAL files                                 │
│                                                           │
│  Triggers:                                                │
│  • checkpoint_timeout elapsed (default: 5min)             │
│  • WAL grows beyond max_wal_size (default: 1GB)           │
│  • Manual: CHECKPOINT; command                            │
│  • pg_ctl stop / restart                                  │
│  • pg_start_backup()                                      │
└───────────────────────────────────────────────────────────┘
```

### Monitoring Checkpoints

```sql
-- View checkpoint statistics
SELECT
    checkpoints_timed,
    checkpoints_req,
    checkpoint_write_time / 1000 AS write_time_sec,
    checkpoint_sync_time / 1000 AS sync_time_sec,
    buffers_checkpoint,
    buffers_clean,
    buffers_backend
FROM pg_stat_bgwriter;
```

### Optimal Checkpoint Settings

```ini
# For production workloads
checkpoint_timeout = '15min'           # More time between checkpoints
checkpoint_completion_target = 0.9     # Spread writes over 90% of interval
max_wal_size = '4GB'                   # Allow more WAL before forced checkpoint
min_wal_size = '1GB'                   # Keep WAL recycled
```

> **⚠️ Best Practice:** If `checkpoints_req` is much higher than `checkpoints_timed`, your checkpoints are being forced by WAL growth too frequently. Increase `max_wal_size` to reduce forced checkpoints.

---

## 6.8 Chapter Summary

| Component | PostgreSQL | Oracle | Purpose |
|-----------|------------|--------|---------|
| Main Process | Postmaster | Listener + PMON | Accept connections, manage processes |
| Worker Process | Backend | Server Process | Execute client queries |
| Data Cache | Shared Buffers | Buffer Cache (SGA) | Cache frequently accessed data pages |
| Write Log | WAL (pg_wal/) | Redo Logs | Crash recovery, replication |
| Transaction Log | CLOG (pg_xact/) | Undo Tablespace | Track transaction commit status |
| Background Writer | bgwriter | DBWR | Write dirty buffers to disk |
| Log Writer | WAL Writer | LGWR | Flush WAL buffer to disk |
| Checkpoint | Checkpointer | CKPT | Ensure data consistency on disk |
| Archive | WAL Archiver | ARCH | Archive WAL for backup/PITR |
| Maintenance | Autovacuum | Segment Advisor | Reclaim space, update statistics |

---

*Next Chapter: [Chapter 7 — Database Maintenance Operations](./Chapter-07-Database-Maintenance-Operations.md)*
