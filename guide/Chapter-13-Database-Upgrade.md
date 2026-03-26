# Chapter 13: Database Upgrade

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 13.1 PostgreSQL Versioning and Upgrades

PostgreSQL releases a **major version** every year (usually in September/October). 
- Major versions (e.g., 14, 15, 16, 17) introduce new features and change the internal data format.
- Minor versions (e.g., 17.1, 17.2, 17.3) contain only bug fixes and security patches.

| Upgrade Type | Requires Downtime? | Method |
|--------------|--------------------|--------|
| **Minor** (17.1 → 17.2) | Very short (Restart only) | Update binaries, restart service |
| **Major** (16 → 17) | Yes (Depends on method) | pg_dump/restore, pg_upgrade, Logical Replication |

> **💡 Oracle DBA Tip:** A major PostgreSQL upgrade changes the physical layout of data files on disk. You cannot simply point PostgreSQL 17 binaries at a PostgreSQL 16 data directory. It will refuse to start.

## 13.2 Minor Version Upgrades

Minor upgrades are simple and highly recommended. They do not change the data format.

```bash
# Example on RHEL/Rocky Linux (Upgrading 17.1 to 17.2)

# 1. Check current version
psql -c "SELECT version();"

# 2. Update the OS packages
sudo dnf update postgresql17-server postgresql17

# 3. Restart the service
sudo systemctl restart postgresql-17

# 4. Verify new version
psql -c "SELECT version();"
```

## 13.3 Major Version Upgrades: Approaches

There are three main ways to perform a major version upgrade:

1. **Dump and Restore (`pg_dumpall`)**
   - **Pros:** Cleanest method. Rebuilds all tables and indexes perfectly without bloat.
   - **Cons:** Very slow for large databases (requires massive downtime).

2. **In-place Upgrade (`pg_upgrade`)**
   - **Pros:** Fast (if using hard links, it takes seconds regardless of database size).
   - **Cons:** Keeps existing bloat. Requires careful preparation.

3. **Logical Replication**
   - **Pros:** Near-zero downtime. Fallback is easy.
   - **Cons:** Complex to set up. Requires primary keys on all replicated tables. Doesn't replicate DDL automatically during migration.

---

## 13.4 Using pg_upgrade (The Standard Approach)

`pg_upgrade` upgrades the cluster in-place by updating the system catalogs. Instead of copying data files, it can create "hard links" to the old files, making the upgrade almost instantaneous.

### Prerequisites

1. Both the old and new PostgreSQL binaries must be installed.
2. An empty data directory for the new version must be initialized (`initdb`).
3. The old cluster must be shut down cleanly.

### Step-by-Step pg_upgrade Example (PG 16 → PG 17)

```bash
# 1. Install PG 17 Binaries
sudo dnf install postgresql17-server postgresql17-contrib

# 2. Initialize the PG 17 Data Directory
sudo /usr/pgsql-17/bin/postgresql-17-setup initdb
# (Or manually: /usr/pgsql-17/bin/initdb -D /var/lib/pgsql/17/data)

# 3. Stop both clusters (if the new one is running)
sudo systemctl stop postgresql-16
sudo systemctl stop postgresql-17

# 4. Switch to postgres user
sudo su - postgres

# 5. Run pg_upgrade in CHECK mode (Dry Run)
# This is crucial! It verifies compatibility (extensions, data types, etc.)
/usr/pgsql-17/bin/pg_upgrade \
  -b /usr/pgsql-16/bin/ \
  -B /usr/pgsql-17/bin/ \
  -d /var/lib/pgsql/16/data/ \
  -D /var/lib/pgsql/17/data/ \
  --check

# If changes are needed (e.g., dropping incompatible extensions), the check will fail
# Fix the issues, restart PG 16, fix them, shut down PG 16, and check again.

# 6. Run the actual upgrade WITH HARD LINKS (--link or -k)
# Without --link, it copies every file (takes hours). 
# With --link, it finishes in seconds but modifies the old cluster's files (no easy fallback).
/usr/pgsql-17/bin/pg_upgrade \
  -b /usr/pgsql-16/bin/ \
  -B /usr/pgsql-17/bin/ \
  -d /var/lib/pgsql/16/data/ \
  -D /var/lib/pgsql/17/data/ \
  --link

# 7. Start the new cluster
exit # back to root
sudo systemctl start postgresql-17
sudo systemctl enable postgresql-17

# 8. Post-Upgrade Steps (CRITICAL)
# Run the newly generated analyze script to update planner statistics
sudo su - postgres
/usr/pgsql-17/bin/vacuumdb --all --analyze-in-stages

# 9. Clean up (Once you are 100% sure the upgrade succeeded)
# ./delete_old_cluster.sh
```

## 13.5 Using Logical Replication (Zero-Downtime)

For massive systems requiring minimal downtime, logical replication is the modern approach.

### Architecture

```
┌─────────────────┐       Logical       ┌─────────────────┐
│  OLD SERVER     │    Replication      │  NEW SERVER     │
│  (PG 16)        │ ──────────────────► │  (PG 17)        │
│  Port 5432      │                     │  Port 5433      │
└─────────────────┘                     └─────────────────┘
```

### Process Overview

1. Install PG 17 on new hardware (or new port).
2. Use `pg_dump --schema-only` to copy all schemas, roles, and object definitions from PG 16 to PG 17.
3. On PG 16 (Publisher):
   ```sql
   CREATE PUBLICATION upgrade_pub FOR ALL TABLES;
   ```
4. On PG 17 (Subscriber):
   ```sql
   CREATE SUBSCRIPTION upgrade_sub 
   CONNECTION 'host=old_server port=5432 user=repl_user dbname=prod' 
   PUBLICATION upgrade_pub;
   ```
5. **Initial Sync:** PG 17 begins copying all existing data from PG 16 while PG 16 is still serving production traffic.
6. **Streaming:** Once initial copy finishes, PG 17 streams real-time changes.
7. **Cutover (The only downtime):**
   - Stop application writes to PG 16.
   - Wait for PG 17 subscription to catch up (`pg_stat_subscription`).
   - Repoint application connection strings to PG 17.
   - Drop subscription on PG 17.
   - Restart application.

## 13.6 Handling Extensions During Upgrades

PostgreSQL extensions must be carefully managed during major upgrades. 

### Before Upgrading
You must update extensions to their latest versions supported by the *old* cluster before migrating.

```sql
ALTER EXTENSION postgis UPDATE;
```

### Extension Binaries
If you use third-party extensions (like PostGIS), their OS binaries must be installed for *both* versions paths.

```bash
# During the pg_upgrade check:
sudo dnf install postgis35_16 postgis35_17
```

### Updating Extensions Post-Upgrade
After `pg_upgrade`, system catalogs are updated, but you must manually update the extension entries in the new cluster:

```sql
ALTER EXTENSION postgis UPDATE;
```

## 13.7 Verifying the Upgrade

1. Verify the version:
   ```sql
   SELECT version();
   ```
2. Check database sizes (they should be nearly identical):
   ```sql
   SELECT pg_size_pretty(pg_database_size('production_db'));
   ```
3. Check application logs for deprecated syntax errors. (e.g., PG 15 removed `PUBLIC` creation rights on the `public` schema; PG 16 tightened SSL configs).
4. Run application test suites.

## 13.8 Chapter Summary

| Upgrade Method | Downtime | Best For | Fallback Option |
|----------------|----------|----------|-----------------|
| `pg_dump`/`restore` | High | Small DBs, changing architectures | Very easy (old DB untouched) |
| `pg_upgrade` (copy mode) | Medium | Medium DBs, cautious approach | Easy (old DB untouched) |
| `pg_upgrade --link` | Low (Seconds) | Large DBs in maintenance windows | Difficult (requires ZFS/LVM snapshots or full restore) |
| Logical Replication | Near-Zero | Huge DBs, critical production apps | Easy (failback via reverse logical replication) |

---

*Next Chapter: [Chapter 14 — Partitioning](./Chapter-14-Partitioning.md)*
