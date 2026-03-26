# Chapter 16: Migration

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 16.1 Overview of Database Migrations

Migrating to PostgreSQL from another RDBMS (Relational Database Management System) like Oracle, SQL Server, or MySQL involves much more than just moving data. It involves converting schema definitions, translating procedural code (PL/SQL to PL/pgSQL), and adapting applications.

### The Migration Lifecycle

1. **Assessment:** Analyze the source database. Count tables, rows, stored procedures, triggers, and proprietary features used.
2. **Schema Conversion:** Convert DDL from the source dialect to standard PostgreSQL.
3. **Data Migration:** Extract data from the source and load it into PostgreSQL.
4. **Code Conversion:** Rewrite stored procedures, functions, and triggers into PL/pgSQL.
5. **Testing/Tuning:** Verify data integrity. Tune queries (Oracle optimizer behaves differently than PostgreSQL planner).
6. **Cutover Strategy:** Perform the final sync (using logical replication or downtime window) and switch the application.

---

## 16.2 Major Migration Challenges

When moving to PostgreSQL, you will encounter structural and behavioral differences:

### 1. Data Types
| Oracle/SQL Server | PostgreSQL | Note |
|-------------------|------------|------|
| `VARCHAR2(n)` | `VARCHAR(n)` or `TEXT` | `TEXT` has no length limit and is perfectly performant in PG. |
| `NUMBER(p, s)` | `NUMERIC(p, s)` | Equivalent precision. |
| `DATE` (Oracle) | `TIMESTAMP` | Oracle's DATE includes time. PG's `DATE` is date-only! Use `TIMESTAMP` instead. |
| `CLOB` | `TEXT` | Both store large character objects. |
| `BLOB` | `BYTEA` | PostgreSQL uses byte array for binary objects. |

### 2. Case Sensitivity
- **Oracle:** Unquoted identifiers default to `UPPERCASE` (`SELECT * FROM table` = `TABLE`). String comparison is generally case-sensitive unless altered by NLS settings.
- **PostgreSQL:** Unquoted identifiers default to `lowercase` (`SELECT * FROM table` = `table`). String comparison is strictly case-sensitive. Use `ILIKE` or the `citext` extension for case-insensitive matches.

### 3. Nulls and Empty Strings
- **Oracle:** Treats `''` (empty string) exactly the same as `NULL`.
- **PostgreSQL:** `''` is an empty string, `NULL` is absence of value. They are completely different. This requires significant code review during migration.

### 4. Transactions and Locks
- **Oracle:** Readers don't block writers, writers don't block readers (Undo segments).
- **PostgreSQL:** Readers don't block writers (MVCC). However, a single error anywhere inside a `BEGIN ... COMMIT` block invalidates the *entire* transaction, requiring a `ROLLBACK`. Oracle allows proceeding after an error.

### 5. Procedural Code (PL/SQL vs PL/pgSQL)
- PL/pgSQL was heavily inspired by Oracle's PL/SQL, making conversion easier than from T-SQL (SQL Server).
- **Packages:** PostgreSQL does not have package structures. Oracle packages must be converted to individual schemas grouping related functions.

---

## 16.3 Common Migration Strategies

### Strategy A: Big Bang (Export/Import)
For smaller databases or applications that can tolerate downtime.

1. Stop Application.
2. Export data from source to CSV/Dump.
3. Import to PostgreSQL using `COPY` or `pg_restore`.
4. Point application to PostgreSQL.
5. Start Application.

### Strategy B: Logical Replication (Zero Downtime)
For critical, large databases where downtime must be kept under 5 minutes.

1. Convert schema and apply to PostgreSQL.
2. Setup a replication tool (e.g., AWS DMS, Debezium, Informatic, Striim) to capture changes (CDC) from the source DB.
3. Let the tool sync initial data (Full Load) while source is active.
4. Let the tool stream ongoing changes (CDC).
5. Stop Application.
6. Wait for replication delay to hit 0.
7. Switch application to PostgreSQL.

---

## 16.4 Essential Migration Tools

### 1. Ora2Pg (Oracle to PostgreSQL)
An incredible, free, open-source Perl script that extracts schemas, data, and converts PL/SQL to PL/pgSQL. (Covered extensively in Chapter 17).

### 2. AWS SCT (Schema Conversion Tool)
A free UI tool by Amazon that analyzes Oracle, SQL Server, and other databases. It generates a comprehensive "Assessment Report" showing exactly how much can be automatically converted versus what needs manual rewrite. It also converts the schema and code.

### 3. AWS DMS (Database Migration Service)
A managed replication tool that handles the data movement (Full Load + CDC). It reads from Oracle LogMiner or SQL Server CDC and writes to PostgreSQL logically.

### 4. pgloader
An open-source tool that migrates MySQL, SQLite, and SQL Server to PostgreSQL in one command. It is incredibly fast and handles data type conversion automatically.

#### pgloader Example (MySQL to PostgreSQL)
```bash
# Install pgloader
sudo apt-get install pgloader

# Migrate an entire MySQL database to PostgreSQL in one line:
pgloader mysql://root:pass@localhost/sakila postgresql://postgres:pass@localhost/sakila_pg
```

---

## 16.5 Migration Best Practices

### 1. Remove Unused Objects Before Migrating
Do not migrate 10 years of garbage. Run queries on the source database to find unused tables, indexes, and stored procedures, and omit them from the migration scope.

### 2. Drop Foreign Keys and Indexes During Data Load
If you are doing a batch load of millions of rows, `INSERT` speed is paramount.
1. Create table structure.
2. Drop all Indexes and Foreign Keys.
3. Load the data using the `COPY` command.
4. Recreate Indexes (use multiple parallel sessions).
5. Add Foreign Keys back.

### 3. Adjust postgresql.conf for Bulk Loading
A production tuning is terrible for bulk loading. Temporarily change these settings during the data migration phase:

```ini
# Temporary settings for massive data load ONLY
shared_buffers = '25% of RAM'
maintenance_work_mem = '4GB'      # Speeds up index creation massively
wal_level = minimal               # Eliminates replication overhead
max_wal_senders = 0               # Disables replication
wal_buffers = '64MB'              
checkpoint_timeout = '1h'         # Reduce checkpoints
max_wal_size = '20GB'             # Let WAL grow
autovacuum = off                  # Do not vacuum during load
```
*(Remember to revert to normal production settings and restart after the load is complete!)*

### 4. Post-Migration `VACUUM ANALYZE`
After data is loaded, PostgreSQL has absolutely no statistics about the new data. Every query will use a sequential scan because the planner assumes the tables are empty.

```sql
-- Must run this across the entire database before running any application queries!
VACUUM (VERBOSE, ANALYZE);
```

---

## 16.6 Chapter Summary

| Source RDBMS | Recommended Converter | Recommended Data Sync | Complexity |
|--------------|-----------------------|-----------------------|------------|
| Oracle | Ora2Pg / AWS SCT | AWS DMS / Ora2Pg | High |
| SQL Server | AWS SCT / Babelfish | AWS DMS / pgloader | Very High |
| MySQL | pgloader | pgloader | Low |

---

*Next Chapter: [Chapter 17 — Oracle to PostgreSQL Migration with Ora2Pg](./Chapter-17-Oracle-to-PostgreSQL-Migration.md)*
