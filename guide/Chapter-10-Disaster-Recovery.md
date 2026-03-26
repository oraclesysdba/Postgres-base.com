# Chapter 10: Disaster Recovery

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 10.1 Full Database Recovery

### Recovery Scenarios

```
┌────────────────────────────────────────────────────────────┐
│              Disaster Recovery Scenarios                     │
│                                                             │
│  Scenario 1: Corrupted data file                           │
│  → Restore from physical backup + replay WAL               │
│                                                             │
│  Scenario 2: Accidental DROP TABLE / DELETE                │
│  → PITR to just before the mistake                         │
│                                                             │
│  Scenario 3: Complete server failure                       │
│  → Restore on new server from backup + WAL archive         │
│                                                             │
│  Scenario 4: Disk failure                                  │
│  → Restore from off-site backup or failover to standby     │
│                                                             │
│  Scenario 5: Logical corruption (bad update)               │
│  → PITR or restore specific table from pg_dump             │
└────────────────────────────────────────────────────────────┘
```

### Full Restore from pg_basebackup

```bash
# 1. Stop PostgreSQL
sudo systemctl stop postgresql-17

# 2. Move/remove corrupt data directory
mv /var/lib/pgsql/17/data /var/lib/pgsql/17/data_corrupt

# 3. Restore from base backup
cp -r /backup/base/ /var/lib/pgsql/17/data

# 4. Fix permissions
chown -R postgres:postgres /var/lib/pgsql/17/data
chmod 700 /var/lib/pgsql/17/data

# 5. Start PostgreSQL (will replay WAL from pg_wal/)
sudo systemctl start postgresql-17

# 6. Verify
psql -U postgres -c "SELECT pg_is_in_recovery();"
psql -U postgres -c "SELECT count(*) FROM employees;"
```

### Full Restore from pgBackRest

```bash
# 1. Stop PostgreSQL
sudo systemctl stop postgresql-17

# 2. Restore
pgbackrest --stanza=production restore

# 3. Start PostgreSQL
sudo systemctl start postgresql-17
```

---

## 10.2 Point-In-Time Recovery (PITR)

PITR allows you to recover the database to any specific point in time — the most powerful disaster recovery feature in PostgreSQL.

### Prerequisites for PITR

```
✅ wal_level = 'replica' (or 'logical')
✅ archive_mode = on
✅ archive_command configured and working
✅ A base backup taken BEFORE the target recovery point
✅ All WAL files from the base backup through the target time
```

### PITR Architecture

```
Time →

Base Backup      WAL Archive Files              Target Recovery Point
(Full Copy)      (Continuous)                         ↓
    │                                                 │
    ▼            ▼──────▼──────▼──────▼──────▼       │
┌────────┐   ┌──────┬──────┬──────┬──────┬──────┐   │
│ Backup │   │ WAL1 │ WAL2 │ WAL3 │ WAL4 │ WAL5 │   │
│ 2AM    │   │      │      │      │      │      │   │
└────────┘   └──────┴──────┴──────┴──────┴──────┘   │
                                                      ▼
                                            "Restore to 2:30 PM"
                                            Only WAL1-WAL4 replayed
```

### PITR Process — Step by Step

```bash
# === Scenario: Accidental DELETE at 14:30:00 ===
# Goal: Recover to 14:29:59

# 1. Stop PostgreSQL
sudo systemctl stop postgresql-17

# 2. Move the current data directory
mv /var/lib/pgsql/17/data /var/lib/pgsql/17/data_damaged

# 3. Restore the base backup
cp -r /backup/base/ /var/lib/pgsql/17/data

# 4. Create recovery configuration
cat > /var/lib/pgsql/17/data/postgresql.auto.conf << 'EOF'
# PITR Recovery Configuration
restore_command = 'cp /archive/wal/%f %p'
recovery_target_time = '2024-06-15 14:29:59'
recovery_target_action = 'pause'
EOF

# 5. Create recovery signal file
touch /var/lib/pgsql/17/data/recovery.signal

# 6. Fix permissions
chown -R postgres:postgres /var/lib/pgsql/17/data
chmod 700 /var/lib/pgsql/17/data

# 7. Start PostgreSQL (recovery mode)
sudo systemctl start postgresql-17

# 8. Verify data (server is in recovery mode)
psql -U postgres -c "SELECT pg_is_in_recovery();"
# Should return: t (true)

# 9. Check data is correct
psql -U postgres -c "SELECT count(*) FROM employees;"

# 10. If data is correct, promote to normal operation
psql -U postgres -c "SELECT pg_wal_replay_resume();"
# OR
pg_ctl -D /var/lib/pgsql/17/data promote
```

### PITR with pgBackRest

```bash
# Much simpler with pgBackRest!

# 1. Stop PostgreSQL
sudo systemctl stop postgresql-17

# 2. Restore to specific time
pgbackrest --stanza=production --type=time \
    --target="2024-06-15 14:29:59" \
    --target-action=promote \
    --delta restore

# 3. Start PostgreSQL
sudo systemctl start postgresql-17
```

### Recovery Target Options

| Parameter | Example | Description |
|-----------|---------|-------------|
| `recovery_target_time` | `'2024-06-15 14:29:59'` | Recover to specific timestamp |
| `recovery_target_xid` | `'12345'` | Recover to specific transaction ID |
| `recovery_target_lsn` | `'0/1A2B3C4D'` | Recover to specific WAL position |
| `recovery_target_name` | `'before_migration'` | Recover to named restore point |
| `recovery_target` | `'immediate'` | Recover to consistent state |
| `recovery_target_inclusive` | `true` / `false` | Include/exclude the target |

### Creating Named Restore Points

```sql
-- Create a named restore point BEFORE risky operations
SELECT pg_create_restore_point('before_schema_migration');

-- Run your DDL/DML changes...
ALTER TABLE employees ADD COLUMN phone VARCHAR(20);
UPDATE employees SET phone = 'TBD';

-- If something goes wrong, PITR to 'before_schema_migration'
```

### Recovery Target Actions

| Action | Description |
|--------|-------------|
| `pause` | Pause recovery at target (allows verification before promoting) |
| `promote` | Automatically promote to read-write at target |
| `shutdown` | Shut down server at target |

---

## 10.3 WAL Restore Process

### Restore Command Configuration

```ini
# postgresql.conf (or postgresql.auto.conf for PITR)

# Local archive
restore_command = 'cp /archive/wal/%f %p'

# Remote archive
restore_command = 'scp backupserver:/archive/wal/%f %p'

# pgBackRest archive
restore_command = 'pgbackrest --stanza=production archive-get %f "%p"'

# With error handling
restore_command = 'test -f /archive/wal/%f && cp /archive/wal/%f %p'
```

### Understanding Recovery Process

```sql
-- During recovery, monitor progress:

-- Check if in recovery
SELECT pg_is_in_recovery();

-- Last WAL received/replayed
SELECT
    pg_last_wal_receive_lsn() AS received_lsn,
    pg_last_wal_replay_lsn() AS replayed_lsn,
    pg_last_xact_replay_timestamp() AS last_replay_time;

-- Recovery progress
SELECT * FROM pg_stat_recovery_prefetch;
```

---

## 10.4 Disaster Recovery Architecture

### Production DR Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                    DISASTER RECOVERY ARCHITECTURE                 │
│                                                                   │
│  ┌─────────────────┐        Streaming        ┌────────────────┐  │
│  │   PRIMARY        │     Replication (sync)   │   STANDBY 1    │  │
│  │   (Production)   │ ──────────────────────► │   (Same DC)    │  │
│  │                   │                         │   Hot Standby  │  │
│  │   10.0.1.10      │                         │   10.0.1.11    │  │
│  └────────┬──────────┘                         └────────────────┘  │
│           │                                                        │
│           │  Streaming Replication (async)                         │
│           │                                                        │
│           ▼                                                        │
│  ┌─────────────────┐                                              │
│  │   STANDBY 2      │                                              │
│  │   (Remote DC)    │  ← For disaster recovery                    │
│  │   Hot Standby    │                                              │
│  │   172.16.1.10    │                                              │
│  └─────────────────┘                                              │
│                                                                    │
│  ┌─────────────────────────────────────────────────────────────┐  │
│  │                    BACKUP INFRASTRUCTURE                     │  │
│  │                                                              │  │
│  │  ┌─────────────┐    ┌──────────────┐    ┌───────────────┐  │  │
│  │  │ pgBackRest  │    │ WAL Archive  │    │ S3/Cloud      │  │  │
│  │  │ Repository  │    │ /archive/wal │    │ Backup Store  │  │  │
│  │  │ Local NFS   │    │              │    │               │  │  │
│  │  └─────────────┘    └──────────────┘    └───────────────┘  │  │
│  │                                                              │  │
│  │  Retention: 2 Full + 14 days WAL + Offsite to S3            │  │
│  └─────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────┘
```

### Recovery Time Objective (RTO) and Recovery Point Objective (RPO)

| Strategy | RPO | RTO | Cost | Complexity |
|----------|-----|-----|------|------------|
| **pg_dump only** | Hours-Days | Hours | Low | Low |
| **pgBackRest + WAL** | Minutes (archive_timeout) | 30-60 min | Medium | Medium |
| **Streaming Replication (async)** | Seconds | Minutes | Medium | Medium |
| **Streaming Replication (sync)** | Zero data loss | Minutes | High | High |
| **Patroni + Streaming** | Zero data loss + auto-failover | Seconds | High | High |

### DR Testing Checklist

| # | Test | Frequency |
|---|------|-----------|
| 1 | Restore from full backup | Monthly |
| 2 | PITR to a specific timestamp | Monthly |
| 3 | Failover to standby | Quarterly |
| 4 | Switchover (planned failover) | Quarterly |
| 5 | Restore single table from dump | Monthly |
| 6 | Verify backup integrity | Weekly |
| 7 | Full DR drill (new server) | Semi-annually |

---

## 10.5 Chapter Summary

| Recovery Type | Method | RPO | Tool |
|---------------|--------|-----|------|
| Full Restore | Physical backup + WAL | Last backup | pg_basebackup / pgBackRest |
| PITR | Base backup + WAL replay to timestamp | Any point | pgBackRest / manual |
| Table Restore | Logical backup | Last pg_dump | pg_restore |
| Failover | Promote standby | Near-zero | pg_ctl promote / Patroni |

---

*Next Chapter: [Chapter 11 — Extensions in PostgreSQL](./Chapter-11-Extensions-in-PostgreSQL.md)*
