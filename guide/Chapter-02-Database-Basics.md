# Chapter 2: Database Basics

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 2.1 Introduction to the PostgreSQL Cluster Architecture

In PostgreSQL, the term **"cluster"** does not refer to a multi-node cluster (as in Oracle RAC). Instead, it refers to a **single PostgreSQL server instance** that manages a collection of databases.

### Cluster Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                 PostgreSQL Cluster (Instance)                │
│                                                              │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐    │
│  │ postgres │  │  mydb    │  │  appdb   │  │template0 │    │
│  │   (DB)   │  │   (DB)   │  │   (DB)   │  │   (DB)   │    │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘    │
│                                                              │
│  Shared Resources:                                           │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ • Shared Memory (shared_buffers)                     │   │
│  │ • WAL (Write-Ahead Log)                              │   │
│  │ • Background Processes                                │   │
│  │ • Configuration (postgresql.conf, pg_hba.conf)       │   │
│  │ • pg_wal/ directory                                   │   │
│  │ • Global catalog (pg_authid, pg_database, etc.)      │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                              │
│  Data Directory ($PGDATA):  /var/lib/pgsql/17/data/         │
└─────────────────────────────────────────────────────────────┘
```

> **💡 Oracle DBA Tip:**
> - Oracle: 1 instance = 1 database (with multiple schemas/users)
> - PostgreSQL: 1 instance (cluster) = multiple databases (each with multiple schemas)
> - Oracle's "schema" ≈ PostgreSQL's "schema" (both are namespaces for objects)
> - Oracle's "instance" ≈ PostgreSQL's "cluster"

### Template Databases

PostgreSQL includes two special template databases:

| Template | Purpose | Can Be Modified? |
|----------|---------|------------------|
| `template0` | Clean, unmodified template; used for restoring databases with different encoding | No (should remain pristine) |
| `template1` | Default template for new databases; can be customized with extensions and objects | Yes |

```sql
-- Create a new database from template1 (default)
CREATE DATABASE mydb;

-- Create a database from template0 (for specific encoding)
CREATE DATABASE mydb_utf8
    TEMPLATE = template0
    ENCODING = 'UTF8'
    LC_COLLATE = 'en_US.UTF-8'
    LC_CTYPE = 'en_US.UTF-8';
```

---

## 2.2 Creating and Initializing a Cluster

### Using initdb

The `initdb` command initializes a new PostgreSQL data directory (cluster):

```bash
# Basic initialization
initdb -D /var/lib/pgsql/17/data

# With specific encoding and locale
initdb -D /var/lib/pgsql/17/data \
    --encoding=UTF8 \
    --locale=en_US.UTF-8 \
    --data-checksums

# With WAL directory on separate disk (for performance)
initdb -D /var/lib/pgsql/17/data \
    --waldir=/wal_disk/pg_wal \
    --data-checksums \
    --encoding=UTF8
```

### initdb Key Options

| Option | Description |
|--------|-------------|
| `-D, --pgdata` | Location of the data directory |
| `--encoding` | Default encoding for new databases |
| `--locale` | Default locale |
| `--data-checksums` | Enable page checksums (recommended for production) |
| `--waldir` | Location for WAL files (separate disk recommended) |
| `-U, --username` | Name of the database superuser (default: OS user) |
| `-A, --auth` | Default authentication method for local connections |
| `--auth-host` | Authentication method for TCP/IP connections |
| `--auth-local` | Authentication method for local-socket connections |

> **⚠️ Best Practice:** Always use `--data-checksums` in production environments. This enables detection of data corruption. Once a cluster is created without checksums, you cannot enable them without recreating the cluster (or using `pg_checksums` in newer versions while the server is stopped).

---

## 2.3 Cluster Operations: START, STOP, RESTART, STATUS

### Using pg_ctl

`pg_ctl` is the primary utility for managing a PostgreSQL server:

#### START

```bash
# Basic start
pg_ctl -D /var/lib/pgsql/17/data start

# Start with specific log file
pg_ctl -D /var/lib/pgsql/17/data -l /var/log/postgresql/startup.log start

# Start with specific options
pg_ctl -D /var/lib/pgsql/17/data -o "-p 5433 -c shared_buffers=1GB" start

# Start and wait for the server to be ready
pg_ctl -D /var/lib/pgsql/17/data -w start
```

#### STOP

```bash
# Smart shutdown (waits for all clients to disconnect) — Default
pg_ctl -D /var/lib/pgsql/17/data stop -m smart

# Fast shutdown (disconnects all clients, clean shutdown) — Recommended
pg_ctl -D /var/lib/pgsql/17/data stop -m fast

# Immediate shutdown (abrupt, like kill -9, requires recovery on restart)
pg_ctl -D /var/lib/pgsql/17/data stop -m immediate
```

| Shutdown Mode | Behavior | Equivalent |
|---------------|----------|------------|
| **smart** | Waits for all clients to disconnect, then shuts down | Oracle: `SHUTDOWN NORMAL` |
| **fast** | Disconnects all clients, rolls back transactions, clean shutdown | Oracle: `SHUTDOWN IMMEDIATE` |
| **immediate** | Abrupt shutdown, no clean shutdown, recovery needed on restart | Oracle: `SHUTDOWN ABORT` |

#### RESTART

```bash
# Fast restart (recommended)
pg_ctl -D /var/lib/pgsql/17/data restart -m fast

# Restart with wait
pg_ctl -D /var/lib/pgsql/17/data -w restart
```

#### STATUS

```bash
# Check server status
pg_ctl -D /var/lib/pgsql/17/data status
```

Output example:
```
pg_ctl: server is running (PID: 12345)
/usr/pgsql-17/bin/postgres "-D" "/var/lib/pgsql/17/data/"
```

#### RELOAD (Apply configuration changes without restart)

```bash
# Reload configuration
pg_ctl -D /var/lib/pgsql/17/data reload

# Or from psql
SELECT pg_reload_conf();
```

### Using systemctl (Linux)

```bash
# RHEL/Rocky Linux
sudo systemctl start postgresql-17
sudo systemctl stop postgresql-17
sudo systemctl restart postgresql-17
sudo systemctl reload postgresql-17
sudo systemctl status postgresql-17
sudo systemctl enable postgresql-17    # Enable at boot

# Debian/Ubuntu
sudo systemctl start postgresql
sudo systemctl stop postgresql
sudo systemctl restart postgresql
sudo systemctl reload postgresql
sudo systemctl status postgresql
sudo systemctl enable postgresql
```

---

## 2.4 Understanding PostgreSQL Environment Variables

Environment variables simplify PostgreSQL administration by eliminating the need to specify connection parameters repeatedly.

### Core Environment Variables

| Variable | Description | Default | Oracle Equivalent |
|----------|-------------|---------|-------------------|
| `PGDATA` | Data directory path | None | `ORACLE_BASE`, `ORACLE_HOME` |
| `PGHOST` | Hostname of the server | Local socket | `ORACLE_SID` + `TNS` |
| `PGPORT` | Port number | 5432 | `LISTENER PORT` |
| `PGUSER` | Default username | OS user | `ORACLE_USER` |
| `PGPASSWORD` | Password (not recommended — use `.pgpass`) | None | — |
| `PGDATABASE` | Default database to connect to | Same as `PGUSER` | `ORACLE_SID` |

### Detailed Explanation

#### PGDATA

Specifies the location of the PostgreSQL data directory:

```bash
# Set PGDATA
export PGDATA=/var/lib/pgsql/17/data

# Now pg_ctl can be used without -D flag
pg_ctl start      # Automatically uses $PGDATA
pg_ctl status     # Automatically uses $PGDATA
pg_ctl stop -m fast
```

#### PGHOST

Specifies the server host:

```bash
# Connect to a remote server
export PGHOST=db-server-01.company.com

# Now psql connects to that host by default
psql -U myuser -d mydb
# Equivalent to: psql -h db-server-01.company.com -U myuser -d mydb
```

#### PGPORT

Specifies the server port:

```bash
# If running PostgreSQL on a non-default port
export PGPORT=5433

# Now all tools connect to port 5433
psql -U postgres
pg_dump mydb > backup.sql
```

#### PGUSER

Specifies the default username:

```bash
export PGUSER=app_admin

# Now psql connects as app_admin by default
psql -d mydb
# Equivalent to: psql -U app_admin -d mydb
```

#### PGPASSWORD

Specifies the password (use with caution):

```bash
# Set password (NOT RECOMMENDED for interactive use)
export PGPASSWORD=mysecretpassword

# Better alternative: use .pgpass file
# Create ~/.pgpass with format:
# hostname:port:database:username:password
echo "db-server:5432:mydb:app_user:s3cr3t" >> ~/.pgpass
chmod 600 ~/.pgpass
```

#### PGDATABASE

Specifies the default database:

```bash
export PGDATABASE=production_db

# Now psql connects to production_db by default
psql
# Equivalent to: psql -d production_db
```

### Setting Environment Variables

#### Session Level (temporary)

```bash
# Set for the current session only
export PGDATA=/var/lib/pgsql/17/data
export PGPORT=5432
export PGDATABASE=mydb
```

#### System Level (permanent)

```bash
# Add to the postgres user's .bash_profile
cat >> ~/.bash_profile << 'EOF'
# PostgreSQL Environment Variables
export PGDATA=/var/lib/pgsql/17/data
export PATH=/usr/pgsql-17/bin:$PATH
export PGPORT=5432
export PGDATABASE=postgres
export LD_LIBRARY_PATH=/usr/pgsql-17/lib
EOF

# Apply changes
source ~/.bash_profile
```

#### For systemd services

```bash
# Create or edit /etc/systemd/system/postgresql-17.service.d/override.conf
sudo systemctl edit postgresql-17

# Add environment variables
[Service]
Environment=PGDATA=/custom/data/path
Environment=PGPORT=5433
```

### Benefits of Environment Variables in Automation Scripts

```bash
#!/bin/bash
# Example: Automated backup script using environment variables

export PGHOST=prod-db-server
export PGPORT=5432
export PGUSER=backup_user
export PGDATABASE=production

# No need to specify connection parameters in every command
BACKUP_DIR="/backups/$(date +%Y%m%d)"
mkdir -p "$BACKUP_DIR"

# pg_dump automatically uses the environment variables
pg_dump -Fc > "$BACKUP_DIR/production_$(date +%H%M%S).dump"

# Verify
pg_restore --list "$BACKUP_DIR/production_*.dump"

echo "Backup completed successfully at $(date)"
```

---

## 2.5 Creating and Managing Databases

### Creating Databases

```sql
-- Basic database creation
CREATE DATABASE myapp;

-- With full options
CREATE DATABASE production_db
    OWNER = app_admin
    ENCODING = 'UTF8'
    LC_COLLATE = 'en_US.UTF-8'
    LC_CTYPE = 'en_US.UTF-8'
    TABLESPACE = ts_production
    CONNECTION LIMIT = 100
    TEMPLATE = template0
    IS_TEMPLATE = false;

-- Create database with specific parameters
CREATE DATABASE analytics_db
    OWNER = analyst
    ENCODING = 'UTF8'
    TEMPLATE = template0;
```

#### From Command Line

```bash
# Using createdb utility
createdb -U postgres -O app_admin myapp
createdb -U postgres -E UTF8 -T template0 production_db
```

### Managing Databases

```sql
-- List all databases
\l                                    -- psql shortcut
SELECT datname, datdba, encoding, datcollate FROM pg_database;

-- Rename a database
ALTER DATABASE myapp RENAME TO new_myapp;

-- Change owner
ALTER DATABASE myapp OWNER TO new_owner;

-- Set connection limit
ALTER DATABASE myapp CONNECTION LIMIT 50;

-- Set database-level configuration
ALTER DATABASE myapp SET work_mem = '128MB';
ALTER DATABASE myapp SET timezone = 'UTC';

-- Drop a database
DROP DATABASE IF EXISTS old_db;

-- Drop with force (disconnect active sessions first — PG 13+)
DROP DATABASE old_db WITH (FORCE);
```

### Database Size Queries

```sql
-- Size of a specific database
SELECT pg_size_pretty(pg_database_size('myapp'));

-- Size of all databases
SELECT
    datname AS database_name,
    pg_size_pretty(pg_database_size(datname)) AS size
FROM pg_database
ORDER BY pg_database_size(datname) DESC;
```

---

## 2.6 Understanding Schemas

Schemas are **namespaces** within a database that organize database objects (tables, views, functions, etc.).

### Schema Architecture

```
Database: myapp
│
├── Schema: public (default)
│   ├── Table: users
│   ├── Table: orders
│   └── View: active_users
│
├── Schema: hr
│   ├── Table: employees
│   ├── Table: departments
│   └── Function: get_salary()
│
├── Schema: finance
│   ├── Table: transactions
│   ├── Table: accounts
│   └── View: monthly_report
│
└── Schema: audit
    ├── Table: audit_log
    └── Function: log_change()
```

### Managing Schemas

```sql
-- Create a schema
CREATE SCHEMA hr;

-- Create schema with owner
CREATE SCHEMA finance AUTHORIZATION finance_admin;

-- Create schema and objects in one statement
CREATE SCHEMA sales
    CREATE TABLE customers (id SERIAL PRIMARY KEY, name TEXT)
    CREATE VIEW active_customers AS SELECT * FROM customers;

-- Set search_path (equivalent to Oracle's current schema)
SET search_path TO hr, public;

-- Show current search_path
SHOW search_path;

-- Set default search path for a user
ALTER USER app_user SET search_path TO app_schema, public;

-- Drop schema
DROP SCHEMA hr;                    -- Fails if schema contains objects
DROP SCHEMA hr CASCADE;            -- Drops schema and all contained objects

-- List schemas
\dn                                -- psql shortcut
SELECT schema_name FROM information_schema.schemata;
```

> **💡 Oracle DBA Tip:** In Oracle, each user has their own schema automatically. In PostgreSQL, schemas must be explicitly created and assigned. The `public` schema is the default namespace.

---

## 2.7 Data Types and Table Creation

### Common Data Types

| Category | PostgreSQL Type | Oracle Equivalent | Description |
|----------|----------------|-------------------|-------------|
| **Integer** | `SMALLINT` | `NUMBER(5)` | 2 bytes, -32768 to 32767 |
| | `INTEGER` / `INT` | `NUMBER(10)` | 4 bytes, ±2 billion |
| | `BIGINT` | `NUMBER(19)` | 8 bytes, ±9.2 quintillion |
| | `SERIAL` | `NUMBER + SEQUENCE` | Auto-incrementing integer |
| | `BIGSERIAL` | `NUMBER + SEQUENCE` | Auto-incrementing bigint |
| **Decimal** | `NUMERIC(p,s)` | `NUMBER(p,s)` | Exact decimal |
| | `REAL` | `BINARY_FLOAT` | 4-byte floating point |
| | `DOUBLE PRECISION` | `BINARY_DOUBLE` | 8-byte floating point |
| **String** | `VARCHAR(n)` | `VARCHAR2(n)` | Variable-length string |
| | `CHAR(n)` | `CHAR(n)` | Fixed-length string |
| | `TEXT` | `CLOB` | Unlimited variable-length text |
| **Date/Time** | `DATE` | `DATE` (includes time in Oracle!) | Date only (no time in PG) |
| | `TIMESTAMP` | `TIMESTAMP` | Date and time |
| | `TIMESTAMPTZ` | `TIMESTAMP WITH TIME ZONE` | Timestamp with timezone |
| | `TIME` | — | Time only |
| | `INTERVAL` | `INTERVAL` | Time interval |
| **Boolean** | `BOOLEAN` | `NUMBER(1)` or `CHAR(1)` | true/false/null |
| **Binary** | `BYTEA` | `BLOB` / `RAW` | Binary data |
| **JSON** | `JSON` | — | JSON text |
| | `JSONB` | — | Binary JSON (indexable) |
| **UUID** | `UUID` | `RAW(16)` | Universally unique identifier |
| **Array** | `INTEGER[]` | — | Array of any type |
| **Network** | `INET`, `CIDR` | — | IP addresses |

> **⚠️ Important Difference:** Oracle's `DATE` includes both date AND time, while PostgreSQL's `DATE` is date only. Use `TIMESTAMP` or `TIMESTAMPTZ` for date+time in PostgreSQL.

### Creating Tables

```sql
-- Basic table creation
CREATE TABLE employees (
    emp_id          SERIAL PRIMARY KEY,
    first_name      VARCHAR(50) NOT NULL,
    last_name       VARCHAR(50) NOT NULL,
    email           VARCHAR(100) UNIQUE NOT NULL,
    hire_date       DATE DEFAULT CURRENT_DATE,
    salary          NUMERIC(12,2) CHECK (salary > 0),
    department_id   INTEGER REFERENCES departments(dept_id),
    is_active       BOOLEAN DEFAULT true,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    metadata        JSONB
);

-- Table with tablespace
CREATE TABLE large_data (
    id          BIGSERIAL PRIMARY KEY,
    data        TEXT,
    created_at  TIMESTAMPTZ DEFAULT NOW()
) TABLESPACE ts_large;

-- Temporary table (session-scoped)
CREATE TEMPORARY TABLE temp_results (
    id      INTEGER,
    result  TEXT
);

-- Unlogged table (faster writes, not crash-safe, not replicated)
CREATE UNLOGGED TABLE staging_data (
    id      SERIAL,
    raw     JSONB
);
```

### Table Management

```sql
-- Add a column
ALTER TABLE employees ADD COLUMN phone VARCHAR(20);

-- Drop a column
ALTER TABLE employees DROP COLUMN phone;

-- Rename a column
ALTER TABLE employees RENAME COLUMN first_name TO fname;

-- Change data type
ALTER TABLE employees ALTER COLUMN salary TYPE NUMERIC(15,2);

-- Add a constraint
ALTER TABLE employees ADD CONSTRAINT chk_email CHECK (email LIKE '%@%');

-- Table information
\d employees            -- Describe table
\d+ employees           -- Detailed table info
\dt                     -- List all tables
\dt+ hr.*               -- List tables in hr schema with sizes

-- Table size
SELECT pg_size_pretty(pg_total_relation_size('employees'));
```

---

## 2.8 SQL Language Basics

### Connecting and Basic Navigation

```sql
-- Connect to a database
\c mydb                         -- Connect to database mydb
\c mydb app_user                -- Connect as app_user to mydb

-- psql meta-commands
\l                              -- List databases
\dt                             -- List tables
\dv                             -- List views
\di                             -- List indexes
\ds                             -- List sequences
\df                             -- List functions
\dn                             -- List schemas
\du                             -- List roles/users
\dx                             -- List extensions
\dp                             -- Show access privileges

-- Help
\h CREATE TABLE                 -- SQL command help
\?                              -- psql command help

-- Output formatting
\x                              -- Toggle expanded display
\a                              -- Toggle aligned output
\pset format csv                -- CSV output
\timing                         -- Toggle query timing
```

### Basic DML Operations

```sql
-- INSERT
INSERT INTO employees (first_name, last_name, email, salary, department_id)
VALUES ('John', 'Smith', 'john.smith@company.com', 75000, 1);

-- INSERT multiple rows
INSERT INTO employees (first_name, last_name, email, salary, department_id)
VALUES
    ('Jane', 'Doe', 'jane.doe@company.com', 82000, 2),
    ('Mike', 'Brown', 'mike.brown@company.com', 68000, 1),
    ('Sarah', 'Wilson', 'sarah.wilson@company.com', 91000, 3);

-- INSERT with RETURNING (PostgreSQL specific — very useful!)
INSERT INTO employees (first_name, last_name, email, salary)
VALUES ('Alex', 'Lee', 'alex.lee@company.com', 70000)
RETURNING emp_id, first_name, last_name;

-- UPDATE
UPDATE employees SET salary = salary * 1.10 WHERE department_id = 1;

-- UPDATE with RETURNING
UPDATE employees SET salary = 80000
WHERE emp_id = 5
RETURNING emp_id, first_name, salary;

-- DELETE
DELETE FROM employees WHERE is_active = false;

-- DELETE with RETURNING
DELETE FROM employees WHERE emp_id = 10 RETURNING *;

-- UPSERT (INSERT ... ON CONFLICT — PostgreSQL 9.5+)
INSERT INTO employees (emp_id, first_name, last_name, email, salary)
VALUES (1, 'John', 'Smith', 'john.smith@company.com', 85000)
ON CONFLICT (emp_id)
DO UPDATE SET salary = EXCLUDED.salary, first_name = EXCLUDED.first_name;
```

### Basic Queries

```sql
-- SELECT all
SELECT * FROM employees;

-- SELECT specific columns with condition
SELECT first_name, last_name, salary
FROM employees
WHERE salary > 70000
ORDER BY salary DESC;

-- Using LIMIT and OFFSET (Pagination)
SELECT * FROM employees
ORDER BY emp_id
LIMIT 10 OFFSET 20;

-- DISTINCT
SELECT DISTINCT department_id FROM employees;

-- Using BETWEEN, IN, LIKE
SELECT * FROM employees WHERE salary BETWEEN 50000 AND 100000;
SELECT * FROM employees WHERE department_id IN (1, 2, 3);
SELECT * FROM employees WHERE email LIKE '%@company.com';
SELECT * FROM employees WHERE first_name ILIKE 'john%';  -- case-insensitive

-- NULL handling
SELECT * FROM employees WHERE phone IS NULL;
SELECT COALESCE(phone, 'N/A') AS phone FROM employees;
```

> **💡 Oracle DBA Tip:**
> - PostgreSQL uses `ILIKE` for case-insensitive LIKE (Oracle uses `UPPER()` or `NLS_COMP`)
> - PostgreSQL supports `RETURNING` clause on INSERT/UPDATE/DELETE (Oracle uses `RETURNING INTO`)
> - PostgreSQL uses `LIMIT/OFFSET` instead of Oracle's `ROWNUM` or `FETCH FIRST`

---

## 2.9 Chapter Summary

| Topic | Key Takeaway |
|-------|--------------|
| Cluster | A PostgreSQL cluster is one server instance managing multiple databases |
| Templates | `template0` (pristine) and `template1` (customizable) are base templates |
| initdb | Always use `--data-checksums` for production |
| Start/Stop | Use `pg_ctl` or `systemctl`, prefer `-m fast` for stopping |
| Environment Variables | `PGDATA`, `PGHOST`, `PGPORT`, `PGUSER`, `PGDATABASE` simplify automation |
| Schemas | Namespaces within a database to organize objects |
| Data Types | Key difference: PG `DATE` = date only, Oracle `DATE` = date + time |
| RETURNING | PostgreSQL's `RETURNING` clause is a powerful DML feature |

---

*Next Chapter: [Chapter 3 — SQL Fundamentals](./Chapter-03-SQL-Fundamentals.md)*
