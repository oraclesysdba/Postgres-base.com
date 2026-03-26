# Chapter 18: AWS RDS for PostgreSQL

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 18.1 Introduction to Amazon RDS

Amazon Relational Database Service (RDS) is a fully managed database service. AWS handles the OS, patching, backups, and high availability, allowing the DBA to focus on schema design, query tuning, and application performance.

### RDS vs. Self-Hosted (EC2/On-Prem)

| Feature | RDS for PostgreSQL | Self-Hosted PostgreSQL |
|---------|--------------------|------------------------|
| **OS Access (SSH/Root)** | ❌ No | ✅ Yes |
| **Backups** | ✅ Automated (Snapshots) | ⚠️ Manual (pgBackRest/pg_dump) |
| **High Availability** | ✅ Multi-AZ (1-click) | ⚠️ Manual (Patroni, Streaming Rep) |
| **Extensions** | ⚠️ Only AWS-approved list | ✅ Any extension allowed |
| **File System Access** | ❌ No (`pg_wal` is hidden) | ✅ Yes |
| **Superuser Privileges** | ⚠️ `rds_superuser` (Limited) | ✅ True `postgres` superuser |

> **💡 Oracle DBA Tip:** Working in RDS is similar to working with an Oracle PDB (Pluggable Database) in a multi-tenant environment where you don't control the CDB or the host OS. You cannot use tools like `strace`, `perf`, or edit `postgresql.conf` directly on the server.

---

## 18.2 RDS Architecture

### Storage Types
1. **General Purpose (gp3):** Baseline performance with scalable IOPS/throughput. Best for most workloads.
2. **Provisioned IOPS (io2 Block Express):** For mission-critical, high-I/O workloads demanding microsecond latency.
3. **Magnetic:** Legacy, avoid.

### Multi-AZ Deployments
- When enabled, AWS synchronously replicates the data to a standby instance in a different Availability Zone (AZ).
- If the primary fails, AWS automatically updates the DNS endpoint to point to the standby. Failover usually takes 60-120 seconds.
- Multi-AZ standbys cannot be used for read operations!

### Read Replicas
- Read replicas use asynchronous streaming replication.
- You can create up to 15 read replicas (Standard) or more (Aurora).
- Unlike the Multi-AZ standby, read replicas **can** serve SELECT traffic.

---

## 18.3 Managing RDS Configuration (Parameter Groups)

You cannot SSH into an RDS instance to edit `postgresql.conf` or `pg_hba.conf`. AWS uses **Parameter Groups** instead.

### Navigating Parameter Groups
1. Open the AWS RDS Console.
2. Go to **Parameter groups**.
3. Create a custom parameter group (e.g., `pg17-production`).
4. Modify parameters (e.g., set `shared_buffers`, `work_mem`).
5. Attach the group to the RDS instance and reboot.

### Key RDS-Specific Parameters
- `rds.logical_replication`: Set to `1` to enable logical replication (changes `wal_level` to `logical`). Requires a reboot.
- `rds.force_autovacuum_logging_level`: Logs autovacuum activities.

---

## 18.4 Connecting and Administration

Since you don't have SSH access, all administration must be done via SQL connections (`psql`, pgAdmin, or DBeaver).

### The rds_superuser Role
When you create an RDS instance, the master user is granted the `rds_superuser` role. This is the highest privilege available, but it is **not** a true PostgreSQL superuser. 
For example, `rds_superuser` cannot:
- Read files outside the database directory.
- Run C-language functions directly.
- Modify certain system catalogs.

### Killing Connections in RDS

Since you can't use `kill -9` on the OS level, you use SQL:

```sql
-- View active queries
SELECT pid, usename, state, query 
FROM pg_stat_activity 
WHERE state != 'idle';

-- Cancel a query gracefully
SELECT pg_cancel_backend(12345);

-- Terminate the connection brutally
SELECT pg_terminate_backend(12345);
```

### Viewing Logs
Logs (`postgresql.log`) are accessed via the AWS Console, AWS CLI, or CloudWatch Logs. 

```bash
# AWS CLI example to tail the current log
aws rds download-db-log-file-portion \
    --db-instance-identifier my-prod-db \
    --log-file-name error/postgresql.log.2024-06-15-10 \
    --tail
```

To enable extensive logging in your Parameter Group:
```ini
log_min_duration_statement = 1000
log_statement = 'ddl'
log_lock_waits = 1
```

---

## 18.5 Monitoring with Performance Insights

Database monitoring is crucial in RDS because OS tools aren't available.

1. **CloudWatch Metrics:** Shows OS-level stats (CPU, Freeable Memory, Read/Write IOPS, Network Throughput).
2. **Performance Insights (PI):** The primary tool for query tuning.
   - Shows "Average Active Sessions" (AAS).
   - Identifies the top SQL statements consuming database load.
   - Shows wait events (e.g., `IO:DataFileRead`, `LWLock:buffer_mapping`).

> **💡 Oracle DBA Tip:** Performance Insights is the AWS RDS equivalent of Oracle's AWR (Automatic Workload Repository) and Active Session History (ASH).

---

## 18.6 Extensions in RDS

RDS supports over 80 extensions, but they must be approved by AWS.

```sql
-- View allowed extensions
SHOW rds.extensions;

-- Install the pg_stat_statements extension (Requires Parameter Group modification first)
CREATE EXTENSION pg_stat_statements;

-- Install PostGIS
CREATE EXTENSION postgis;
CREATE EXTENSION fuzzystrmatch;
CREATE EXTENSION postgis_tiger_geocoder;
CREATE EXTENSION postgis_topology;
```

---

## 18.7 Backups and Restores

RDS handles physical backups automatically using snapshots.

### Automated Backups
- Stored in S3 (highly durable).
- Retention period: 0 to 35 days.
- Continuous WAL archiving allows Point-In-Time Recovery (PITR) to any second within the retention window.

### Manual Snapshots
- Can be taken at any time and kept forever until manually deleted.

### Restoring (The Catch)
When you perform a PITR or restore a snapshot, **RDS creates a completely new instance with a new endpoint URL.** You cannot restore data "in-place" over the existing instance. You must wait for the new instance to spin up, and then switch your application's connection string to the new URL.

---

## 18.8 Chapter Summary

| RDS Feature | Description | Difference from Self-Hosted |
|-------------|-------------|-----------------------------|
| Configuration| Parameter Groups | No `postgresql.conf` access |
| High Availability | Multi-AZ (Sync) | Managed by AWS |
| Read Scalability | Read Replicas (Async) | Easy 1-click creation |
| Tuning | Performance Insights | AWR/ASH equivalent |
| Recovery | Snapshots / PITR | Always creates a *new* instance |
| File Access | None | Can't load extensions manually |

---

*Next Chapter: [Chapter 19 — PostgreSQL DBA Tools](./Chapter-19-PostgreSQL-DBA-Tools.md)*
