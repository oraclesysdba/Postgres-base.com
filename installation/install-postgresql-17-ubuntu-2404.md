# Install PostgreSQL 17 on Ubuntu 24.04

> **Versions:** PostgreSQL 17

## Overview

This article covers the step-by-step installation of PostgreSQL 17 on **Ubuntu 24.04 LTS (Noble Numbat)** using the official PostgreSQL APT repository. After installation, we configure the server, set up authentication, and verify the database is running.

## Prerequisites

- Ubuntu 24.04 LTS (server or desktop)
- Root or sudo access
- Internet connectivity

## Step 1: Add the PostgreSQL APT Repository

Ubuntu's default repositories may not include the latest PostgreSQL version. Use the official PGDG (PostgreSQL Global Development Group) repository:

```bash
# Install prerequisites
sudo apt update
sudo apt install -y curl ca-certificates gnupg

# Import the repository signing key
curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo gpg --dearmor -o /usr/share/keyrings/postgresql-keyring.gpg

# Add the repository
echo "deb [signed-by=/usr/share/keyrings/postgresql-keyring.gpg] http://apt.postgresql.org/pub/repos/apt noble-pgdg main" | sudo tee /etc/apt/sources.list.d/pgdg.list
```

## Step 2: Install PostgreSQL 17

```bash
sudo apt update
sudo apt install -y postgresql-17 postgresql-client-17
```

Verify the installation:

```bash
psql --version
```

**Output:**
```
psql (PostgreSQL) 17.x (Ubuntu 17.x-1.pgdg24.04+1)
```

## Step 3: Verify the Service

PostgreSQL starts automatically after installation:

```bash
sudo systemctl status postgresql
```

**Output:**
```
● postgresql.service - PostgreSQL RDBMS
     Loaded: loaded (/usr/lib/systemd/system/postgresql.service; enabled)
     Active: active (exited)
```

Check the cluster status:

```bash
pg_lsclusters
```

**Output:**
```
Ver Cluster Port Status Owner    Data directory                 Log file
17  main    5432 online postgres /var/lib/postgresql/17/main     /var/log/postgresql/postgresql-17-main.log
```

## Step 4: Connect to PostgreSQL

```bash
# Switch to the postgres system user
sudo -i -u postgres

# Open the psql shell
psql
```

```sql
-- Verify the version
SELECT version();

-- List databases
\l

-- Exit psql
\q
```

## Step 5: Configure Authentication

### 5.1 Set a Password for the postgres User

```sql
-- Inside psql
ALTER USER postgres WITH PASSWORD 'YourStrongPassword!';
```

### 5.2 Edit pg_hba.conf

```bash
sudo nano /etc/postgresql/17/main/pg_hba.conf
```

Change the local authentication method from `peer` to `scram-sha-256` for password-based local connections:

```
# TYPE  DATABASE        USER            ADDRESS         METHOD
local   all             all                             scram-sha-256
host    all             all             127.0.0.1/32    scram-sha-256
host    all             all             ::1/128         scram-sha-256
```

### 5.3 Allow Remote Connections (Optional)

Edit `postgresql.conf`:

```bash
sudo nano /etc/postgresql/17/main/postgresql.conf
```

Change:

```
listen_addresses = '*'    # Default: 'localhost'
```

Add a remote access rule to `pg_hba.conf`:

```
host    all             all             0.0.0.0/0       scram-sha-256
```

> **Warning:** Opening connections to `0.0.0.0/0` allows any IP. In production, restrict to specific subnets or use a firewall.

### 5.4 Reload Configuration

```bash
sudo systemctl reload postgresql
```

## Step 6: Create a Database and User

```sql
-- Connect as postgres
sudo -u postgres psql

-- Create a new user
CREATE USER myapp WITH PASSWORD 'AppPassword123!';

-- Create a database owned by the new user
CREATE DATABASE myapp_db OWNER myapp;

-- Grant privileges
GRANT ALL PRIVILEGES ON DATABASE myapp_db TO myapp;

-- Exit
\q
```

Test the connection:

```bash
psql -h localhost -U myapp -d myapp_db
```

## Step 7: Basic Configuration Tuning

Edit `/etc/postgresql/17/main/postgresql.conf` and adjust based on your server resources:

```bash
# Memory (example for a server with 8 GB RAM)
shared_buffers = 2GB              # 25% of total RAM
effective_cache_size = 6GB        # 75% of total RAM
work_mem = 64MB                   # Per-operation sort memory
maintenance_work_mem = 512MB      # For VACUUM, CREATE INDEX

# WAL
wal_buffers = 64MB
checkpoint_completion_target = 0.9

# Connections
max_connections = 200

# Logging
logging_collector = on
log_directory = 'log'
log_filename = 'postgresql-%Y-%m-%d.log'
log_statement = 'ddl'             # Log DDL statements
log_min_duration_statement = 1000 # Log queries > 1 second
```

Restart after changes:

```bash
sudo systemctl restart postgresql
```

## Step 8: Enable PostgreSQL on Boot

This is done automatically on Ubuntu, but verify:

```bash
sudo systemctl enable postgresql
```

## Useful Commands Summary

| Command | Description |
|---|---|
| `sudo systemctl start postgresql` | Start PostgreSQL |
| `sudo systemctl stop postgresql` | Stop PostgreSQL |
| `sudo systemctl restart postgresql` | Restart PostgreSQL |
| `sudo systemctl reload postgresql` | Reload configuration |
| `sudo systemctl status postgresql` | Check status |
| `pg_lsclusters` | List all clusters |
| `sudo -u postgres psql` | Open psql as postgres |
| `pg_isready` | Check if the server is accepting connections |

## Uninstall (If Needed)

```bash
sudo apt remove --purge postgresql-17 postgresql-client-17
sudo rm -rf /var/lib/postgresql/17/
sudo rm -rf /etc/postgresql/17/
sudo deluser --remove-home postgres
```

## Notes

- The PGDG repository is the recommended source for PostgreSQL packages on Ubuntu/Debian — it provides the latest minor releases promptly.
- Always use **scram-sha-256** over `md5` for password authentication (PostgreSQL 10+ default).
- On production servers, adjust `shared_buffers`, `work_mem`, and `max_connections` based on workload — the defaults are conservative.
- Consider installing **postgresql-17-contrib** for useful extensions like `pg_stat_statements`.

## See Also

- [PostgreSQL 17 on Docker](../linux-docker/postgresql-docker-compose.md)
- [pg_stat_statements Complete Guide](../extensions/pg-stat-statements-guide.md)
- [Performance Tuning: EXPLAIN ANALYZE Deep Dive](../performance/explain-analyze-deep-dive.md)
- [PostgreSQL APT Repository](https://www.postgresql.org/download/linux/ubuntu/)
