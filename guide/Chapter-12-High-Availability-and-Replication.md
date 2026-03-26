# Chapter 12: High Availability and Replication

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 12.1 PostgreSQL Replication Architecture

High Availability (HA) in PostgreSQL is traditionally achieved through **Streaming Replication**, where an active Primary server sends changes (Write-Ahead Logs) to one or more Standby servers.

```
┌─────────────────────────────────────────────────────────────┐
│                 Streaming Replication Architecture           │
│                                                             │
│  ┌─────────────────────┐          ┌─────────────────────┐  │
│  │   PRIMARY           │          │   STANDBY           │  │
│  │                     │          │                     │  │
│  │  1. Client writes   │          │                     │  │
│  │     Data (INSERT)   │          │                     │  │
│  │         │           │          │                     │  │
│  │         ▼           │          │                     │  │
│  │  2. WAL Record      │          │                     │  │
│  │     Written         │          │                     │  │
│  │         │           │          │                     │  │
│  │         ▼           │          │                     │  │
│  │  3. WAL Sender     ◄── TCP ──► │ 4. WAL Receiver     │  │
│  │     Process         │   5432   │    Process          │  │
│  │                     │          │         │           │  │
│  │                     │          │         ▼           │  │
│  │                     │          │  5. Replay WAL      │  │
│  │                     │          │     Records         │  │
│  └─────────────────────┘          └─────────────────────┘  │
│                                                             │
│  ✅ Primary handles Reads & Writes                          │
│  ✅ Standby handles Reads only (Hot Standby)                │
└─────────────────────────────────────────────────────────────┘
```

> **💡 Oracle DBA Tip:** Streaming replication is exactly analogous to **Oracle Data Guard** (Physical Standby). Logical replication is analogous to **Oracle GoldenGate**. 

## 12.2 Synchronous vs. Asynchronous Replication

By default, PostgreSQL replication is **asynchronous**.

### Asynchronous Replication (Default)
1. Client commits transaction.
2. Primary writes to local WAL and acknowledges COMMIT to client.
3. Primary streams WAL to Standby (in background).
- **Pros:** Fast, no impact on Primary's write performance. Primary stays fully available even if Standby crashes.
- **Cons:** Window of data loss if Primary crashes before WAL is sent to Standby.

### Synchronous Replication
1. Client commits transaction.
2. Primary writes to local WAL.
3. Primary streams WAL to Standby.
4. Primary **waits** for Standby to acknowledge receipt (or flush) of WAL.
5. Primary acknowledges COMMIT to client.
- **Pros:** Zero data loss (RPO = 0). Guaranteed consistency.
- **Cons:** Write latency increases (waits for network RTT + Standby disk). If Standby goes down, Primary **blocks all writes** unless configured carefully.

### Configuring Synchronous Replication

```ini
# On Primary (postgresql.conf)
synchronous_standby_names = 'standby1'         # Name of the standby
synchronous_commit = on                        # 'on'(flush), 'remote_write'(OS cache), 'remote_apply'

# Avoid Primary blocking if all standbys die:
# Use multiple standbys or 'ANY 1 (standby1, standby2)'
```

## 12.3 Setting Up Streaming Replication

### Step 1: Configure the Primary Server

```ini
# postgresql.conf
listen_addresses = '*'
wal_level = replica
max_wal_senders = 10                # Max concurrent standby connections
max_replication_slots = 10          # Number of replication slots

# Set up archiving (Highly recommended)
archive_mode = on
archive_command = 'cp %p /archive/wal/%f'
```

### Step 2: Allow Standby to Connect (pg_hba.conf)

```
# TYPE    DATABASE        USER            ADDRESS                 METHOD
host      replication     repl_user       10.0.1.20/32            scram-sha-256
```

### Step 3: Create replication user

```sql
CREATE ROLE repl_user WITH REPLICATION LOGIN PASSWORD 'Repl_P@ss123';
```

### Step 4: Take Base Backup from Standby

Run this on the **Standby** server:

```bash
# Ensure Standby directory is empty
rm -rf /var/lib/pgsql/17/data/*

# Use pg_basebackup to clone the Primary
pg_basebackup -h 10.0.1.10 -D /var/lib/pgsql/17/data -U repl_user -v -P -Xs -R
```

The `-R` flag automatically creates the `standby.signal` file and writes connection information to `postgresql.auto.conf` on the Standby:

```ini
# Generated automatically by pg_basebackup -R
primary_conninfo = 'host=10.0.1.10 port=5432 user=repl_user password=Repl_P@ss123'
```

### Step 5: Start the Standby

```bash
sudo systemctl start postgresql-17
```

### Step 6: Monitor Replication

```sql
-- On Primary
SELECT * FROM pg_stat_replication;

-- View replication lag (in bytes)
SELECT 
    client_addr, 
    state, 
    sync_state, 
    pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS replication_lag_bytes
FROM pg_stat_replication;

-- On Standby
SELECT * FROM pg_stat_wal_receiver;

-- Check if Standby is in recovery
SELECT pg_is_in_recovery();
```

## 12.4 Replication Slots

In normal replication, if the Standby disconnects, the Primary continues writing WAL. If the Primary exhausts `max_wal_size` or `wal_keep_size`, it may recycle (delete) WAL files before the Standby reconnects. 
The Standby is then permanently broken and must be rebuilt from scratch.

**Replication Slots** solve this. They guarantee the Primary will retain WAL files until the Standby explicitly acknowledges receiving them.

```sql
-- 1. Create a physical replication slot on Primary
SELECT pg_create_physical_replication_slot('standby1_slot');

-- 2. Configure Standby to use the slot (in postgresql.auto.conf)
primary_slot_name = 'standby1_slot'

-- Restart Standby

-- 3. Monitor slots on Primary
SELECT slot_name, plugin, slot_type, active, restart_lsn 
FROM pg_replication_slots;
```

> **⚠️ Warning:** If a Standby using a slot goes down permanently, the Primary will never delete WAL files. The Primary's disk will eventually fill up and crash! Monitor `pg_replication_slots.active` and drop orphaned slots: `SELECT pg_drop_replication_slot('standby1_slot');`

## 12.5 Failover and Switchover Concepts

### Failover (Unplanned)
When the Primary crashes unexpectedly, you promote the Standby to become the new Primary.

```bash
# On Standby
pg_ctl promote -D /var/lib/pgsql/17/data
# OR via SQL:
# SELECT pg_promote();
```

The server drops the `standby.signal` file and begins accepting writes. The old Primary cannot simply rejoin as a Standby; it must be rebuilt (often using `pg_rewind`).

### pg_rewind
If the old Primary comes back online after a failover, it has diverging disk blocks. `pg_rewind` cleverly synchronizes the old Primary back to the *new* Primary without copying the entire database, similar to Oracle's `FLASHBACK DATABASE`.

```bash
# On OLD Primary (while stopped)
pg_rewind --target-pgdata=/var/lib/pgsql/17/data \
          --source-server='host=10.0.1.20 port=5432 user=repl_user dbname=postgres'
```

### Switchover (Planned)
Controlled role reversal for maintenance:
1. Stop applications
2. Stop Primary gracefully (`pg_ctl stop -m fast`)
3. Ensure Standby has replayed all WAL
4. Promote Standby
5. Use `pg_rewind` (or rebuild) the old Primary as the new Standby
6. Re-point applications

### Automated Failover Tools
Manual failover is dangerous and slow. In production, use third-party tools for high availability:
1. **Patroni** (Industry standard. Uses etcd/Consul/ZooKeeper for distributed consensus)
2. **Repmgr** (Simpler, good for specific setups)
3. **Keepalived + Scripts** (Legacy, error-prone)

## 12.6 Logical Replication

While streaming physical replication copies *everything* block-for-block, **Logical Replication** decodes WAL into SQL-like changes (INSERT, UPDATE, DELETE) and applies them.

### Use Cases for Logical Replication
- Replicating specific tables or schemas (not the whole cluster)
- Replicating between different major PostgreSQL versions (e.g., PG 12 → PG 17)
- Replicating to a data warehouse (e.g., PostgreSQL → Kafka, Snowflake)
- Multi-master active-active architectures (very complex, requires conflict resolution)

### Setting up Logical Replication (Publisher / Subscriber)

**On the Primary (Publisher):**
```ini
# postgresql.conf
wal_level = logical
```
```sql
-- Create publication for specific tables
CREATE PUBLICATION pub_sales FOR TABLE orders, customers;

-- Alternatively: Create publication for all tables
CREATE PUBLICATION pub_all_tables FOR ALL TABLES;
```

**On the Target (Subscriber):**
*The schema/tables must already exist on the subscriber!*
```sql
-- Create subscription (automatically starts copying initial data, then streams changes)
CREATE SUBSCRIPTION sub_sales 
    CONNECTION 'host=10.0.1.10 port=5432 user=repl_user dbname=sales_db' 
    PUBLICATION pub_sales;

-- Monitor subscription
SELECT * FROM pg_stat_subscription;
```

## 12.7 Chapter Summary

| Feature | Physical Streaming | Logical Replication |
|---------|--------------------|---------------------|
| Unit of Replication | Entire Instance (Cluster) | Tables / Schemas |
| Version Requirement | Exact same major version | Cross-version supported |
| Architecture Uses | High Availability, DR | Upgrades, BI loading |
| Standby Database | Read-only | Read-Write |
| DDL Replication | Yes | No (requires manual management) |
| Slot Required | Optional (but recommended) | Mandatory (managed automatically) |

---

*Next Chapter: [Chapter 13 — Database Upgrade](./Chapter-13-Database-Upgrade.md)*
