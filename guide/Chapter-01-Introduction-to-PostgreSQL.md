# Chapter 1: Introduction to PostgreSQL

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 1.1 Overview and History of PostgreSQL

PostgreSQL is the world's most advanced **open-source relational database management system (RDBMS)**. It is renowned for its robustness, extensibility, standards compliance, and enterprise-grade capabilities. PostgreSQL handles everything from small single-machine applications to large internet-facing applications with many concurrent users.

### Timeline of PostgreSQL Evolution

```
1986    POSTGRES project started at UC Berkeley by Professor Michael Stonebraker
1994    Postgres95 — SQL language support added
1996    Renamed to PostgreSQL (to reflect SQL capability)
2005    PostgreSQL 8.0 — Native Windows support, PITR
2010    PostgreSQL 9.0 — Streaming Replication, Hot Standby
2016    PostgreSQL 10  — Logical Replication, Declarative Partitioning
2019    PostgreSQL 12  — Improved Partitioning, JIT compilation
2021    PostgreSQL 14  — Connection multiplexing, pipeline mode
2022    PostgreSQL 15  — MERGE command, improved logical replication
2023    PostgreSQL 16  — Parallel query improvements, pg_stat_io
2024    PostgreSQL 17  — Incremental backup, improved vacuum
```

### Key Milestones

| Year | Version | Major Feature |
|------|---------|---------------|
| 1996 | 6.0 | First PostgreSQL release |
| 2001 | 7.1 | WAL (Write-Ahead Logging) |
| 2005 | 8.0 | Windows native port, PITR, Tablespaces |
| 2008 | 8.3 | Full text search, HOT updates |
| 2010 | 9.0 | Hot Standby, Streaming Replication |
| 2012 | 9.2 | Index-only scans, JSON data type |
| 2016 | 9.6 | Parallel query execution |
| 2017 | 10 | Logical replication, Declarative Partitioning |
| 2019 | 12 | CTE inlining, Pluggable storage |
| 2022 | 15 | MERGE, PUBLIC schema privilege change |
| 2024 | 17 | Incremental backup support |

---

## 1.2 Key Features and Advantages

### Core Features

PostgreSQL provides a rich set of features that make it suitable for enterprise deployments:

| Feature | Description |
|---------|-------------|
| **ACID Compliance** | Full transaction support with Atomicity, Consistency, Isolation, Durability |
| **MVCC** | Multi-Version Concurrency Control — readers never block writers |
| **Extensibility** | Custom data types, functions, operators, index types, and procedural languages |
| **SQL Standards** | Most SQL:2016 standard compliant database |
| **JSON/JSONB** | Native support for both JSON and binary JSON (JSONB) |
| **Full Text Search** | Built-in full text search engine with ranking and stemming |
| **Partitioning** | Declarative table partitioning (Range, List, Hash) |
| **Replication** | Streaming replication, logical replication, synchronous replication |
| **Window Functions** | Advanced analytics with OVER(), PARTITION BY, ROW_NUMBER(), etc. |
| **CTEs** | Common Table Expressions including recursive CTEs |
| **Parallel Query** | Multi-core parallel query execution |
| **Tablespaces** | Distribute data across multiple storage devices |
| **Foreign Data Wrappers** | Access external data sources as local tables |
| **Extensions** | Rich ecosystem (PostGIS, pg_stat_statements, TimescaleDB, etc.) |

### Enterprise-Grade Advantages

1. **No Licensing Costs** — 100% open-source under the PostgreSQL License (similar to MIT/BSD)
2. **Community-Driven** — Massive global development community with regular releases
3. **Battle-Tested** — Used by Apple, Instagram, Spotify, Netflix, and major banks
4. **Security** — Row-level security, SSL/TLS, LDAP/GSSAPI/Certificate authentication
5. **Scalability** — Handles terabytes of data and thousands of concurrent connections
6. **Cross-Platform** — Runs on Linux, Windows, macOS, FreeBSD, and more

---

## 1.3 Comparison with Other Databases

### PostgreSQL vs Oracle Database

This comparison is essential for Oracle DBAs transitioning to PostgreSQL:

| Feature | Oracle | PostgreSQL |
|---------|--------|------------|
| **Licensing** | Commercial (very expensive) | Free, open-source |
| **MVCC** | Undo segments | Tuple versioning in heap |
| **Instance Architecture** | Single instance = 1 DB (multiple schemas) | Single instance = multiple databases (cluster) |
| **Data Dictionary** | DBA_*, ALL_*, USER_* views | Information_schema, pg_catalog |
| **Tablespace** | Supports tablespaces | Supports tablespaces |
| **Partitioning** | Range, List, Hash, Composite | Range, List, Hash (Declarative) |
| **Replication** | Data Guard, GoldenGate | Streaming, Logical replication |
| **Backup** | RMAN | pg_dump, pg_basebackup, pgBackRest |
| **Stored Procedures** | PL/SQL | PL/pgSQL (very similar to PL/SQL) |
| **Sequences** | CREATE SEQUENCE | CREATE SEQUENCE (identical syntax) |
| **Materialized Views** | Yes (with refresh) | Yes (REFRESH MATERIALIZED VIEW) |
| **Synonyms** | Yes | Not natively (use search_path or views) |
| **Database Links** | Yes (DB Links) | Foreign Data Wrappers (FDW) |
| **RAC (Clustering)** | Oracle RAC | Citus, Patroni (third-party) |
| **AWR/ASH** | AWR, ASH, ADDM | pg_stat_statements, pg_stat_activity |
| **Flashback** | Flashback Query/Table/Database | Not natively (use PITR) |

> **💡 Oracle DBA Tip:** PostgreSQL's `pg_catalog` schema is equivalent to Oracle's data dictionary. The `information_schema` provides standard SQL metadata access.

### PostgreSQL vs MySQL

| Feature | PostgreSQL | MySQL |
|---------|------------|-------|
| **SQL Compliance** | Highly compliant | Partially compliant |
| **MVCC** | Full MVCC | InnoDB only |
| **JSON Support** | JSONB (binary, indexed) | JSON (text-based) |
| **Partitioning** | Declarative | Range, List, Hash |
| **Full Text Search** | Built-in | Built-in (simpler) |
| **Window Functions** | Full support | Added in MySQL 8.0 |
| **CTE** | Full support (recursive) | Added in MySQL 8.0 |
| **Extensibility** | Very high | Limited |
| **Replication** | Streaming + Logical | Statement/Row-based |

### PostgreSQL vs SQL Server

| Feature | PostgreSQL | SQL Server |
|---------|------------|------------|
| **License** | Free, open-source | Commercial |
| **Platform** | Cross-platform | Windows-centric (Linux in newer) |
| **Extensibility** | Very extensible | CLR integration |
| **JSON** | JSONB with indexing | JSON functions |
| **Partitioning** | Declarative | Table partitioning |
| **HA** | Streaming replication | Always On AG |

---

## 1.4 Installing and Configuring PostgreSQL

### 1.4.1 Installation on Linux (RHEL/CentOS/Rocky Linux)

#### Step 1: Add the PostgreSQL Repository

```bash
# Install the PostgreSQL repo RPM
sudo dnf install -y https://download.postgresql.org/pub/repos/yum/reporpms/EL-9-x86_64/pgdg-redhat-repo-latest.noarch.rpm

# Disable the built-in PostgreSQL module
sudo dnf -qy module disable postgresql
```

#### Step 2: Install PostgreSQL

```bash
# Install PostgreSQL 17 server and client
sudo dnf install -y postgresql17-server postgresql17-contrib
```

#### Step 3: Initialize the Database Cluster

```bash
# Initialize the database cluster
sudo /usr/pgsql-17/bin/postgresql-17-setup initdb

# Enable PostgreSQL to start on boot
sudo systemctl enable postgresql-17

# Start PostgreSQL
sudo systemctl start postgresql-17

# Check status
sudo systemctl status postgresql-17
```

#### Step 4: Verify Installation

```bash
# Switch to postgres user
sudo su - postgres

# Connect to PostgreSQL
psql

# Check version
SELECT version();

# List databases
\l

# Exit
\q
```

### 1.4.2 Installation on Ubuntu/Debian

```bash
# Add the PostgreSQL APT repository
sudo sh -c 'echo "deb http://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" > /etc/apt/sources.list.d/pgdg.list'

# Import the repository signing key
wget --quiet -O - https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo apt-key add -

# Update package lists
sudo apt-get update

# Install PostgreSQL 17
sudo apt-get install -y postgresql-17 postgresql-contrib-17

# PostgreSQL starts automatically on Debian/Ubuntu
sudo systemctl status postgresql
```

### 1.4.3 Installation on Windows

1. **Download** the installer from [https://www.postgresql.org/download/windows/](https://www.postgresql.org/download/windows/)
2. **Run** the EDB installer (graphical wizard)
3. **Select components**: PostgreSQL Server, pgAdmin 4, Command Line Tools, Stack Builder
4. **Set data directory**: `C:\Program Files\PostgreSQL\17\data`
5. **Set password** for the `postgres` superuser
6. **Set port**: Default is `5432`
7. **Complete** the installation

#### Post-Installation (Windows)

```cmd
:: Add PostgreSQL to PATH
set PATH=%PATH%;C:\Program Files\PostgreSQL\17\bin

:: Connect via psql
psql -U postgres

:: or use pgAdmin 4 (graphical tool)
```

### 1.4.4 Installation on macOS

Using **Homebrew** (recommended):

```bash
# Install Homebrew (if not installed)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install PostgreSQL
brew install postgresql@17

# Start PostgreSQL service
brew services start postgresql@17

# Connect
psql postgres
```

Using **Postgres.app** (alternative):

1. Download from [https://postgresapp.com/](https://postgresapp.com/)
2. Drag to Applications folder
3. Open and click "Initialize"
4. Add to PATH: `export PATH="/Applications/Postgres.app/Contents/Versions/latest/bin:$PATH"`

---

## 1.5 Basic Configuration Settings and Initialization

### Default Directory Layouts

| OS | Configuration Directory | Data Directory |
|----|------------------------|----------------|
| RHEL/CentOS | `/var/lib/pgsql/17/data/` | `/var/lib/pgsql/17/data/` |
| Ubuntu/Debian | `/etc/postgresql/17/main/` | `/var/lib/postgresql/17/main/` |
| Windows | `C:\Program Files\PostgreSQL\17\data\` | `C:\Program Files\PostgreSQL\17\data\` |
| macOS (Homebrew) | `/usr/local/var/postgresql@17/` | `/usr/local/var/postgresql@17/` |

### Key Configuration Files

```
$PGDATA/
├── postgresql.conf       # Main server configuration
├── pg_hba.conf           # Host-based authentication
├── pg_ident.conf         # User name mapping
├── PG_VERSION            # PostgreSQL version
├── base/                 # Database files
├── global/               # Cluster-wide tables
├── pg_wal/               # Write-Ahead Log files
├── pg_xact/              # Transaction commit log
├── pg_stat/              # Statistics data
├── pg_stat_tmp/          # Temporary statistics data
└── pg_tblspc/            # Tablespace symlinks
```

### Essential Initial Configuration (postgresql.conf)

```ini
#------------------------------------------------------
# CONNECTION AND AUTHENTICATION
#------------------------------------------------------
listen_addresses = '*'          # Listen on all interfaces (default: localhost)
port = 5432                     # Default PostgreSQL port
max_connections = 200           # Maximum concurrent connections

#------------------------------------------------------
# MEMORY SETTINGS
#------------------------------------------------------
shared_buffers = '2GB'          # 25% of total RAM (recommended)
effective_cache_size = '6GB'    # 75% of total RAM
work_mem = '64MB'               # Per-operation sort memory
maintenance_work_mem = '512MB'  # For VACUUM, CREATE INDEX, etc.

#------------------------------------------------------
# WAL SETTINGS
#------------------------------------------------------
wal_level = replica             # Required for replication/PITR
max_wal_size = '2GB'            # Maximum WAL size before checkpoint
min_wal_size = '512MB'          # Minimum WAL size
checkpoint_completion_target = 0.9

#------------------------------------------------------
# LOGGING
#------------------------------------------------------
logging_collector = on
log_directory = 'log'
log_filename = 'postgresql-%Y-%m-%d_%H%M%S.log'
log_min_duration_statement = 1000  # Log queries taking > 1 second
log_line_prefix = '%t [%p]: [%l-1] user=%u,db=%d,app=%a,client=%h '

#------------------------------------------------------
# AUTOVACUUM
#------------------------------------------------------
autovacuum = on
autovacuum_max_workers = 3
autovacuum_naptime = '1min'
```

### Basic Authentication Configuration (pg_hba.conf)

```
# TYPE  DATABASE        USER            ADDRESS                 METHOD

# Local connections
local   all             postgres                                peer
local   all             all                                     peer

# IPv4 local connections
host    all             all             127.0.0.1/32            scram-sha-256

# IPv4 remote connections
host    all             all             192.168.1.0/24          scram-sha-256

# IPv6 local connections
host    all             all             ::1/128                 scram-sha-256
```

> **💡 Oracle DBA Tip:** In Oracle, authentication is managed through `sqlnet.ora` and the Listener. In PostgreSQL, the `pg_hba.conf` file controls both local and network authentication — similar to a firewall + authentication config combined.

### Verifying the Installation

```sql
-- Connect as postgres superuser
psql -U postgres

-- Check PostgreSQL version
SELECT version();

-- Show current configuration file location
SHOW config_file;

-- Show data directory
SHOW data_directory;

-- Show HBA file location
SHOW hba_file;

-- List all databases
\l

-- List all users/roles
\du

-- Show current settings
SHOW ALL;

-- Show specific setting
SHOW shared_buffers;
SHOW max_connections;
SHOW listen_addresses;
```

### PostgreSQL Service Management Commands

| Action | RHEL/CentOS (systemctl) | Debian/Ubuntu (systemctl) | pg_ctl |
|--------|------------------------|---------------------------|--------|
| Start | `systemctl start postgresql-17` | `systemctl start postgresql` | `pg_ctl -D $PGDATA start` |
| Stop | `systemctl stop postgresql-17` | `systemctl stop postgresql` | `pg_ctl -D $PGDATA stop` |
| Restart | `systemctl restart postgresql-17` | `systemctl restart postgresql` | `pg_ctl -D $PGDATA restart` |
| Reload | `systemctl reload postgresql-17` | `systemctl reload postgresql` | `pg_ctl -D $PGDATA reload` |
| Status | `systemctl status postgresql-17` | `systemctl status postgresql` | `pg_ctl -D $PGDATA status` |

---

## 1.6 Chapter Summary

| Topic | Key Takeaway |
|-------|--------------|
| History | PostgreSQL originated from UC Berkeley's POSTGRES project (1986) |
| License | 100% free, open-source (PostgreSQL License) |
| MVCC | Uses tuple versioning (unlike Oracle's undo segments) |
| Architecture | One instance manages multiple databases (unlike Oracle's 1 instance = 1 DB) |
| Configuration | Three main files: `postgresql.conf`, `pg_hba.conf`, `pg_ident.conf` |
| Installation | Available on Linux, Windows, macOS via packages or source |

---

*Next Chapter: [Chapter 2 — Database Basics](./Chapter-02-Database-Basics.md)*
