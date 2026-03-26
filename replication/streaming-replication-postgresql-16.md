# Streaming Replication Setup in PostgreSQL 16

> **Versions:** PostgreSQL 14 | 15 | 16

## Overview

**Streaming Replication** allows a standby (replica) server to receive and apply WAL (Write-Ahead Log) records from a primary server in near real-time. This provides high availability and read-scaling. This article walks through a complete streaming replication setup on PostgreSQL 16 from scratch.

## Prerequisites

- Two Linux servers (or VMs/containers) with PostgreSQL 16 installed
- Network connectivity between primary and standby on port 5432
- Superuser (postgres) access on both servers
- Primary server: `192.168.1.10`
- Standby server: `192.168.1.20`

## Step 1: Configure the Primary Server

### 1.1 Create a Replication User

```sql
-- On the primary server
CREATE ROLE replicator WITH REPLICATION LOGIN PASSWORD 'SecurePass123!';
```

### 1.2 Configure postgresql.conf

Edit `postgresql.conf` on the primary:

```bash
# /etc/postgresql/16/main/postgresql.conf

listen_addresses = '*'
wal_level = replica               # Required for replication
max_wal_senders = 5               # Max concurrent replication connections
wal_keep_size = 1024              # MB of WAL files to retain (PG13+; replaces wal_keep_segments)
hot_standby = on                  # Allow read queries on standby
```

> **Note:** `wal_keep_size` replaced `wal_keep_segments` in PostgreSQL 13.

### 1.3 Configure pg_hba.conf

Allow the standby to connect for replication:

```bash
# /etc/postgresql/16/main/pg_hba.conf
# TYPE  DATABASE        USER          ADDRESS           METHOD
host    replication     replicator    192.168.1.20/32   scram-sha-256
```

### 1.4 Restart the Primary

```bash
sudo systemctl restart postgresql
```

## Step 2: Set Up the Standby Server

### 2.1 Stop PostgreSQL on the Standby

```bash
sudo systemctl stop postgresql
```

### 2.2 Remove Existing Data Directory

```bash
# CAUTION: This deletes all existing data on the standby
sudo rm -rf /var/lib/postgresql/16/main/*
```

### 2.3 Run pg_basebackup

Take a base backup from the primary:

```bash
sudo -u postgres pg_basebackup \
    -h 192.168.1.10 \
    -U replicator \
    -D /var/lib/postgresql/16/main \
    -Fp -Xs -P -R
```

Flags explained:
- `-h` — Primary server address
- `-U` — Replication user
- `-D` — Target data directory
- `-Fp` — Plain format (files, not tar)
- `-Xs` — Stream WAL during backup
- `-P` — Show progress
- `-R` — Create `standby.signal` and `postgresql.auto.conf` with primary connection info

### 2.4 Verify standby.signal

```bash
ls -la /var/lib/postgresql/16/main/standby.signal
```

The `-R` flag creates this file automatically. Its presence tells PostgreSQL to start in standby mode.

### 2.5 Verify postgresql.auto.conf

```bash
cat /var/lib/postgresql/16/main/postgresql.auto.conf
```

It should contain:

```
primary_conninfo = 'user=replicator password=SecurePass123! channel_binding=prefer host=192.168.1.10 port=5432 sslmode=prefer'
```

### 2.6 Start the Standby

```bash
sudo systemctl start postgresql
```

## Step 3: Verify Replication

### 3.1 Check on the Primary

```sql
-- On the primary: check connected standbys
SELECT
    client_addr,
    state,
    sent_lsn,
    write_lsn,
    flush_lsn,
    replay_lsn,
    sync_state
FROM pg_stat_replication;
```

**Output:**
```
 client_addr   |   state   |  sent_lsn   |  write_lsn  |  flush_lsn  | replay_lsn  | sync_state
---------------+-----------+-------------+-------------+-------------+-------------+------------
 192.168.1.20  | streaming | 0/5000060   | 0/5000060   | 0/5000060   | 0/5000060   | async
```

### 3.2 Check on the Standby

```sql
-- On the standby: verify it is in recovery mode
SELECT pg_is_in_recovery();
```

**Output:**
```
 pg_is_in_recovery
-------------------
 t
```

### 3.3 Replication Lag

```sql
-- On the standby: check lag
SELECT
    now() - pg_last_xact_replay_timestamp() AS replication_lag;
```

## Step 4: Test Replication

```sql
-- On the PRIMARY: create a test table
CREATE TABLE repl_test (id SERIAL PRIMARY KEY, msg TEXT, created_at TIMESTAMPTZ DEFAULT now());
INSERT INTO repl_test (msg) VALUES ('Hello from primary!');
```

```sql
-- On the STANDBY: query the table (read-only)
SELECT * FROM repl_test;
```

**Output:**
```
 id |         msg          |          created_at
----+----------------------+-------------------------------
  1 | Hello from primary!  | 2024-03-15 10:30:00.123456+00
```

```sql
-- On the STANDBY: writes are blocked
INSERT INTO repl_test (msg) VALUES ('test');
-- ERROR:  cannot execute INSERT in a read-only transaction
```

## Step 5: Replication Slots (Recommended)

Replication slots prevent the primary from removing WAL segments that the standby still needs — protecting against replication lag gaps.

```sql
-- On the PRIMARY: create a physical replication slot
SELECT pg_create_physical_replication_slot('standby1_slot');
```

Then on the standby, add to `postgresql.auto.conf`:

```
primary_slot_name = 'standby1_slot'
```

Restart the standby:

```bash
sudo systemctl restart postgresql
```

### Monitor Slot Usage

```sql
-- On the primary
SELECT
    slot_name,
    slot_type,
    active,
    restart_lsn,
    pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) AS slot_lag
FROM pg_replication_slots;
```

## Step 6: Synchronous Replication (Optional)

For zero-data-loss, configure synchronous replication.

On the **standby**, set `application_name` in `postgresql.auto.conf`:

```
primary_conninfo = 'user=replicator password=SecurePass123! host=192.168.1.10 port=5432 application_name=standby1'
```

On the **primary**, edit `postgresql.conf`:

```bash
synchronous_standby_names = 'standby1'
synchronous_commit = remote_apply    # Options: on, remote_write, remote_apply
```

> **Warning:** Synchronous replication means writes on the primary will block until the standby confirms. This adds latency but guarantees no data loss.

## Notes

- `wal_level` must be set to `replica` (or `logical`) — the default since PostgreSQL 10.
- `wal_keep_size` (PostgreSQL 13+) replaced `wal_keep_segments`. Set it high enough to cover expected standby lag.
- **Replication slots** are strongly recommended to avoid WAL file removal issues, but monitor them — an inactive slot will cause unbounded WAL accumulation.
- `pg_basebackup -R` was introduced in **PostgreSQL 12** and eliminates the need to manually create `standby.signal`.
- The `standby.signal` file replaced `recovery.conf` starting in **PostgreSQL 12**.
- For production, configure **SSL** on the replication connection and use **`.pgpass`** instead of passwords in connection strings.

## See Also

- [Logical Replication in PostgreSQL](../replication/logical-replication-postgresql.md)
- [pg_basebackup Complete Guide](../backup-recovery/pg-basebackup-guide.md)
- [Backup & Recovery with pg_dump and PITR](../backup-recovery/backup-recovery-guide.md)
- [Streaming Replication — PostgreSQL Documentation](https://www.postgresql.org/docs/16/warm-standby.html)
