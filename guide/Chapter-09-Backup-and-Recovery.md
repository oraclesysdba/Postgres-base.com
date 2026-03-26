# Chapter 9: Backup & Recovery Techniques

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 9.1 Backup Strategy Overview

```
┌────────────────────────────────────────────────────────────────┐
│              PostgreSQL Backup Methods                          │
│                                                                 │
│  ┌─────────────────────┐      ┌──────────────────────────┐     │
│  │   LOGICAL BACKUP     │      │   PHYSICAL BACKUP         │     │
│  │                      │      │                           │     │
│  │  • pg_dump           │      │  • pg_basebackup          │     │
│  │  • pg_dumpall        │      │  • File System Backup     │     │
│  │  • pg_restore        │      │  • pgBackRest             │     │
│  │                      │      │  • Barman                 │     │
│  │  Dumps SQL or        │      │                           │     │
│  │  custom format       │      │  Copies data directory    │     │
│  │                      │      │  + WAL files              │     │
│  │  ✅ Table-level      │      │                           │     │
│  │  ✅ Cross-version    │      │  ✅ Full cluster           │     │
│  │  ✅ Selective restore │      │  ✅ PITR capable          │     │
│  │  ❌ Slower           │      │  ✅ Faster                │     │
│  │  ❌ No PITR          │      │  ❌ Same pg version       │     │
│  └─────────────────────┘      └──────────────────────────┘     │
└────────────────────────────────────────────────────────────────┘
```

> **💡 Oracle DBA Comparison:**
> | PostgreSQL | Oracle |
> |------------|--------|
> | pg_dump | Data Pump (expdp) |
> | pg_dumpall | Full Data Pump export |
> | pg_restore | Data Pump import (impdp) |
> | pg_basebackup | RMAN BACKUP |
> | pgBackRest | RMAN (full equivalent) |
> | WAL Archiving | Archive Log Mode |

---

## 9.2 Logical Backup Tools

### 9.2.1 pg_dump

`pg_dump` creates a logical backup of a single database.

#### Output Formats

| Format | Flag | Description | Parallel? | pg_restore? |
|--------|------|-------------|-----------|-------------|
| Plain SQL | `-Fp` (default) | SQL script file | No | No (use psql) |
| Custom | `-Fc` | Compressed, flexible | Yes (restore) | Yes |
| Directory | `-Fd` | One file per table | Yes (dump & restore) | Yes |
| Tar | `-Ft` | Tar archive | No | Yes |

#### Basic pg_dump Examples

```bash
# Plain SQL backup
pg_dump -U postgres production_db > backup.sql

# Custom format (RECOMMENDED for production)
pg_dump -U postgres -Fc production_db -f backup.dump

# Directory format with parallel jobs
pg_dump -U postgres -Fd production_db -j 4 -f /backup/production/

# Tar format
pg_dump -U postgres -Ft production_db -f backup.tar

# Backup specific tables
pg_dump -U postgres -Fc -t employees -t departments production_db -f tables.dump

# Backup specific schema
pg_dump -U postgres -Fc -n hr production_db -f hr_schema.dump

# Exclude specific tables
pg_dump -U postgres -Fc -T audit_log -T temp_data production_db -f backup.dump

# Schema only (no data)
pg_dump -U postgres -Fc --schema-only production_db -f schema_only.dump

# Data only (no DDL)
pg_dump -U postgres -Fc --data-only production_db -f data_only.dump

# With compression
pg_dump -U postgres -Fc -Z 9 production_db -f backup.dump.gz

# Verbose output with progress
pg_dump -U postgres -Fc -v production_db -f backup.dump

# Remote backup
pg_dump -h db-server -p 5432 -U backup_user -Fc production_db -f backup.dump
```

#### Important pg_dump Options

| Option | Description |
|--------|-------------|
| `-Fc` | Custom format (recommended) |
| `-Fd` | Directory format (for parallel dump) |
| `-j N` | Number of parallel jobs (directory format only) |
| `-t table` | Dump specific table(s) |
| `-n schema` | Dump specific schema(s) |
| `-T table` | Exclude table(s) |
| `-N schema` | Exclude schema(s) |
| `--schema-only` | DDL only, no data |
| `--data-only` | Data only, no DDL |
| `-Z level` | Compression level (0-9) |
| `--no-owner` | Don't set ownership |
| `--no-privileges` | Don't dump GRANT/REVOKE |
| `--if-exists` | Use IF EXISTS for DROP commands |
| `-v` | Verbose mode |
| `--section` | Dump specific section: pre-data, data, post-data |

### 9.2.2 pg_dumpall

`pg_dumpall` dumps the **entire cluster** (all databases, roles, tablespaces):

```bash
# Full cluster backup (plain SQL only)
pg_dumpall -U postgres > full_cluster_backup.sql

# Globals only (roles, tablespaces — no databases)
pg_dumpall -U postgres --globals-only > globals.sql

# Roles only
pg_dumpall -U postgres --roles-only > roles.sql

# Tablespaces only
pg_dumpall -U postgres --tablespaces-only > tablespaces.sql
```

> **⚠️ Note:** `pg_dumpall` only outputs plain SQL format. For large clusters, dump globals with `pg_dumpall --globals-only` and dump each database individually with `pg_dump -Fc`.

### 9.2.3 pg_restore

`pg_restore` restores databases from custom, directory, or tar format dumps:

```bash
# Restore custom format dump into new database
createdb -U postgres new_production
pg_restore -U postgres -d new_production backup.dump

# Restore with parallel jobs (much faster!)
pg_restore -U postgres -d new_production -j 4 backup.dump

# List contents of a backup
pg_restore -l backup.dump

# Restore specific tables only
pg_restore -U postgres -d new_production -t employees -t departments backup.dump

# Restore schema only
pg_restore -U postgres -d new_production --schema-only backup.dump

# Restore data only
pg_restore -U postgres -d new_production --data-only backup.dump

# Clean (drop) existing objects before restore
pg_restore -U postgres -d production --clean --if-exists backup.dump

# Restore specific schema
pg_restore -U postgres -d new_production -n hr backup.dump

# Restore to a specific section
pg_restore -U postgres -d new_production --section=data backup.dump

# Generate SQL script from custom dump
pg_restore -f restore.sql backup.dump

# Verbose restore
pg_restore -U postgres -d new_production -v backup.dump

# Restore and continue on errors
pg_restore -U postgres -d new_production --if-exists -c backup.dump 2>&1 | tee restore.log
```

#### Restore from Plain SQL

```bash
# Restore plain SQL dump
psql -U postgres -d new_production < backup.sql

# Or with psql
psql -U postgres -d new_production -f backup.sql

# Restore globals
psql -U postgres -f globals.sql
```

---

## 9.3 WAL Archiving

WAL archiving is essential for **Point-In-Time Recovery (PITR)** and **continuous backup**.

### Enable WAL Archiving

```ini
# postgresql.conf
wal_level = replica                    # Minimum for archiving
archive_mode = on                       # Enable archiving
archive_command = 'cp %p /archive/wal/%f'   # Copy WAL to archive
archive_timeout = 300                   # Force archive every 5 minutes (even if not full)
```

```bash
# Create archive directory
mkdir -p /archive/wal
chown postgres:postgres /archive/wal

# Restart PostgreSQL (archive_mode requires restart)
sudo systemctl restart postgresql-17

# Verify archiving
SELECT * FROM pg_stat_archiver;
```

### Archive Command Examples

```ini
# Local copy
archive_command = 'cp %p /archive/wal/%f'

# Remote copy via rsync
archive_command = 'rsync -a %p standby-server:/archive/wal/%f'

# Remote copy via SCP
archive_command = 'scp %p backupserver:/archive/wal/%f'

# With test to prevent overwrite
archive_command = 'test ! -f /archive/wal/%f && cp %p /archive/wal/%f'

# Compress during archive
archive_command = 'gzip -c %p > /archive/wal/%f.gz'
```

---

## 9.4 Physical Backup Methods

### 9.4.1 pg_basebackup

`pg_basebackup` creates a **physical backup** of the entire PostgreSQL cluster.

```bash
# Basic base backup
pg_basebackup -D /backup/base/ -U repl_user -h localhost -p 5432 -Fp -Xs -P

# With compression (tar + gzip)
pg_basebackup -D /backup/base/ -Ft -z -P -U repl_user

# With progress and verbose
pg_basebackup -D /backup/base/ -Fp -Xs -P -v -U repl_user

# Backup with WAL streaming (recommended)
pg_basebackup -D /backup/base/ -Fp -Xs -P -C -S backup_slot -U repl_user

# Incremental backup (PG 17+)
pg_basebackup -D /backup/incremental/ --incremental=/backup/base/backup_manifest
```

#### pg_basebackup Key Options

| Option | Description |
|--------|-------------|
| `-D directory` | Backup destination |
| `-Fp` | Plain format (directory copy) |
| `-Ft` | Tar format |
| `-Xs` | Stream WAL during backup (recommended) |
| `-Xf` | Fetch WAL after backup |
| `-z` | Compress tar output (gzip) |
| `-Z level` | Compression level (0-9) |
| `-P` | Show progress |
| `-v` | Verbose |
| `-c fast` | Fast checkpoint (start backup immediately) |
| `-C` | Create replication slot |
| `-S slot` | Use replication slot |
| `-R` | Create standby.signal and set connection info |
| `--incremental` | Incremental backup (PG 17+) |

### 9.4.2 Low-Level Backup API

For scripts or tools that need low-level control:

```sql
-- Start backup (non-exclusive — PG 15+, exclusive mode removed)
SELECT pg_backup_start('my_backup_label', fast => true);

-- Copy $PGDATA (using rsync, tar, etc.)
-- rsync -a --exclude pg_wal $PGDATA /backup/

-- Stop backup
SELECT * FROM pg_backup_stop(wait_for_archive => true);
-- Returns: lsn, labelfile, spcmapfile
```

> **⚠️ Note:** In PostgreSQL 15+, `pg_start_backup()` and `pg_stop_backup()` were renamed to `pg_backup_start()` and `pg_backup_stop()`. Exclusive backup mode was completely removed.

---

## 9.5 Using pgBackRest

pgBackRest is the **gold standard** for PostgreSQL backup management, providing features comparable to Oracle RMAN.

### pgBackRest Features

```
┌────────────────────────────────────────────────────────────┐
│                      pgBackRest                             │
│                                                             │
│  ✅ Full, Differential, Incremental backups                │
│  ✅ Parallel backup and restore                            │
│  ✅ Backup encryption (AES-256)                            │
│  ✅ Compression (gzip, lz4, zstd)                          │
│  ✅ S3, Azure, GCS compatible storage                      │
│  ✅ PITR (Point-In-Time Recovery)                          │
│  ✅ Backup verification and validation                     │
│  ✅ Repository retention management                        │
│  ✅ Multiple repository support                            │
│  ✅ Delta restore (only restore changed files)             │
│  ✅ Backup catalog and manifest                            │
└────────────────────────────────────────────────────────────┘
```

### Installation

```bash
# RHEL/Rocky Linux
sudo dnf install pgbackrest

# Debian/Ubuntu
sudo apt-get install pgbackrest
```

### Configuration (/etc/pgbackrest/pgbackrest.conf)

```ini
[global]
# Repository settings
repo1-path=/backup/pgbackrest
repo1-retention-full=2
repo1-retention-diff=7
repo1-cipher-type=aes-256-cbc
repo1-cipher-pass=EncryptionPassphrase123

# Compression
compress-type=lz4
compress-level=6

# Parallel processing
process-max=4

# Logging
log-level-console=info
log-level-file=detail
log-path=/var/log/pgbackrest

# Archive push/get
archive-async=y
archive-push-queue-max=4GiB

[production]
pg1-path=/var/lib/pgsql/17/data
pg1-port=5432
pg1-user=postgres
```

### PostgreSQL Configuration for pgBackRest

```ini
# postgresql.conf
wal_level = replica
archive_mode = on
archive_command = 'pgbackrest --stanza=production archive-push %p'
```

### pgBackRest Operations

```bash
# Initialize stanza (first-time setup)
pgbackrest --stanza=production stanza-create

# Verify stanza
pgbackrest --stanza=production check

# Full backup
pgbackrest --stanza=production --type=full backup

# Differential backup (changes since last full)
pgbackrest --stanza=production --type=diff backup

# Incremental backup (changes since last any backup)
pgbackrest --stanza=production --type=incr backup

# List backups
pgbackrest --stanza=production info

# Verify backup integrity
pgbackrest --stanza=production verify

# Restore (full)
pgbackrest --stanza=production restore

# Restore to a point in time
pgbackrest --stanza=production --type=time \
    --target="2024-06-15 14:30:00" restore

# Delta restore (only restore changed files)
pgbackrest --stanza=production --delta restore

# Restore specific database
pgbackrest --stanza=production --db-include=production restore
```

### pgBackRest Backup Schedule (Crontab)

```bash
# /etc/cron.d/pgbackrest
# Full backup every Sunday at 2:00 AM
0 2 * * 0 postgres pgbackrest --stanza=production --type=full backup

# Differential backup Mon-Sat at 2:00 AM
0 2 * * 1-6 postgres pgbackrest --stanza=production --type=diff backup

# Incremental backup every 6 hours
0 */6 * * * postgres pgbackrest --stanza=production --type=incr backup
```

---

## 9.6 Backup Best Practices

| Practice | Recommendation |
|----------|----------------|
| Backup Tool | Use pgBackRest for production |
| Full Backup | Weekly (minimum) |
| Incremental Backup | Daily or more frequently |
| WAL Archiving | Always enable for PITR capability |
| Backup Encryption | Always encrypt backups at rest |
| Backup Testing | Test restore monthly |
| Off-Site Storage | Store backups on separate storage/cloud |
| Retention Policy | Keep at least 2 full backups + 7 days of WAL |
| Monitoring | Alert on backup failures |
| Documentation | Document recovery procedures (RTO/RPO) |

---

*Next Chapter: [Chapter 10 — Disaster Recovery](./Chapter-10-Disaster-Recovery.md)*
