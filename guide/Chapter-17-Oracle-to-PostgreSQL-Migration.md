# Chapter 17: Oracle to PostgreSQL Migration with Ora2Pg

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 17.1 What is Ora2Pg?

**Ora2Pg** is a free and open-source Perl script used to migrate an Oracle database to a PostgreSQL database. It connects to the Oracle database, extracts its structure (tables, views, sequences, indexes, constraints, triggers, grants) and data, and generates SQL scripts that can be loaded into PostgreSQL.

### Key Capabilities
- Extracts schemas, tables, and views.
- Extracts data and formats it for PostgreSQL `COPY` command.
- Converts Oracle PL/SQL code (procedures, functions, triggers, packages) to PostgreSQL PL/pgSQL.
- Estimates the cost of migration (Assessment Report).
- Can migrate MySQL databases as well.

> **💡 Oracle DBA Tip:** Ora2Pg handles the hardest part of the migration: re-writing PL/SQL to PL/pgSQL. While it isn't 100% perfect for extremely complex packages, it typically achieves a 90%+ automated conversion rate, saving months of manual effort.

---

## 17.2 Installing Ora2Pg

Ora2Pg is a Perl application, meaning it requires Perl, the Oracle client libraries, and the PostgreSQL client libraries.

### Prerequisites (Linux/Ubuntu)

```bash
# 1. Install prerequisites
sudo apt-get install -y perl libdbi-perl build-essential alien libaio1

# 2. Install Oracle Instant Client (Download from Oracle website)
# oracle-instantclient-basic-linux.x64.rpm
# oracle-instantclient-sqlplus-linux.x64.rpm
# oracle-instantclient-devel-linux.x64.rpm
sudo alien -i oracle-instantclient*.rpm

# Set environment variables in ~/.bashrc
export ORACLE_HOME=/usr/lib/oracle/21/client64
export LD_LIBRARY_PATH=$ORACLE_HOME/lib
export PATH=$PATH:$ORACLE_HOME/bin

# 3. Install DBD::Oracle (Perl Driver for Oracle)
# This is often the trickiest part of the installation
cpan -i DBD::Oracle

# 4. Install PostgreSQL Client
sudo apt-get install postgresql-client

# 5. Download and Install Ora2Pg
wget https://github.com/darold/ora2pg/archive/v24.0.tar.gz
tar xzf v24.0.tar.gz
cd ora2pg-24.0/
perl Makefile.PL
make && sudo make install
```

---

## 17.3 The Ora2Pg Configuration File

The heart of Ora2Pg is its configuration file (typically `ora2pg.conf`).

### Generating a Template

```bash
# Generate a clean configuration file template
ora2pg --project_base /home/postgres/migration_project --init_project ORCL_DB

# This creates a directory structure:
# migration_project/
# ├── config/
# │   └── ora2pg.conf
# ├── data/
# ├── reports/
# ├── schema/
# │   ├── dblinks/
# │   ├── functions/
# │   ├── packages/
# │   ├── partititions/
# │   ├── procedures/
# │   ├── sequences/
# │   ├── synonyms/
# │   ├── tables/
# │   ├── triggers/
# │   ├── types/
# │   └── views/
# └── sources/
```

### Key Settings in `ora2pg.conf`

```ini
# Connect to Oracle
ORACLE_HOME        /usr/lib/oracle/21/client64
ORACLE_DSN         dbi:Oracle:host=192.168.1.100;sid=ORCL;port=1521
ORACLE_USER        system
ORACLE_PWD         manager123

# The schema to migrate
SCHEMA             HR

# Export Type (What to extract: TABLE, VIEW, GRANT, SEQUENCE, PACKAGE, PROCEDURE, DATA, etc.)
TYPE               TABLE

# Export File Location
OUTPUT             output.sql
BASE_DIR           /home/postgres/migration_project/schema/tables

# PostgreSQL Schema Control
PG_SCHEMA          public

# Performance Tuning
DATA_LIMIT         10000     # Batch size for EXPORT
JOBS               4         # Number of parallel processes to use during export
```

---

## 17.4 Running a Migration Assessment

Before doing any actual migration, you should run an **Assessment Report**. This generates an HTML file estimating how many "man-days" the migration will take, scoring the difficulty of converting specific PL/SQL objects.

```bash
# Set TYPE to SHOW_REPORT
cd /home/postgres/migration_project
ora2pg -t SHOW_REPORT --estimate_cost -c config/ora2pg.conf > reports/migration_report.html
```

Open `migration_report.html` in a browser. It will highlight:
- "A" (Easy) - Automatically converted by Ora2Pg.
- "B" (Medium) - Mostly converted, might need minor manual tweaks.
- "C" (Hard) - Complex logic (e.g., Autonomous Transactions, advanced Oracle-specific hints) requiring manual rewrite.

---

## 17.5 Step-by-Step Migration Process

Once the assessment looks good, execute the export in phases.

### Step 1: Export Table DDL

```bash
# Edit config/ora2pg.conf and set TYPE to TABLE
ora2pg -t TABLE -c config/ora2pg.conf

# This creates tables/table.sql
# Review the file to ensure data types mapped correctly (e.g., NUMBER to NUMERIC).

# Apply to PostgreSQL
psql -h localhost -U postgres -d hr_db -f schema/tables/table.sql
```

### Step 2: Export Packages, Procedures, and Functions

This is where Ora2Pg shines. It translates PL/SQL syntax (cursors, exceptions, arrays) into PL/pgSQL.

```bash
ora2pg -t PACKAGE -c config/ora2pg.conf
ora2pg -t PROCEDURE -c config/ora2pg.conf
ora2pg -t FUNCTION -c config/ora2pg.conf

# Review the output files. Ora2Pg adds comments where it isn't 100% sure about a conversion.
# Apply to PostgreSQL
psql -h localhost -U postgres -d hr_db -f schema/packages/package.sql
```

### Step 3: Export and Import Data

Data migration can be done in two ways:

#### A) Export to File, then Import

```bash
# Export to CSV/COPY format
ora2pg -t COPY -c config/ora2pg.conf -o data.sql -b data/

# Import into PostgreSQL
psql -h localhost -U postgres -d hr_db -f data/data.sql
```

#### B) Direct Stream (Faster, bypasses disk)

You can tell Ora2Pg to connect directly to PostgreSQL and stream the data without saving it to disk.

```bash
# In ora2pg.conf, configure PG_DSN
PG_DSN        dbi:Pg:dbname=hr_db;host=localhost;port=5432
PG_USER       postgres
PG_PWD        pg_pass123

# Run the data export directly into PG
ora2pg -t COPY --pg_dsn "dbi:Pg:dbname=hr_db;host=localhost;port=5432" --pg_user postgres --pg_pwd pg_pass123 -c config/ora2pg.conf
```

### Step 4: Export Constraints and Indexes

It is crucial to load data *before* creating indexes and constraints to maximize speed.

```bash
ora2pg -t INDEX -c config/ora2pg.conf
ora2pg -t CONSTRAINT -c config/ora2pg.conf

# Apply to PostgreSQL (Consider running index creation in parallel)
psql -h localhost -U postgres -d hr_db -f schema/tables/INDEXES_table.sql
psql -h localhost -U postgres -d hr_db -f schema/tables/CONSTRAINTS_table.sql
```

---

## 17.6 Handling Oracle-Specific Features

Ora2Pg helps translate these, but DBAs must understand the differences.

### 1. Autonomous Transactions
Oracle `PRAGMA AUTONOMOUS_TRANSACTION` does not exist natively in PL/pgSQL.
*Solution:* Ora2Pg often converts these by using the `dblink` or `postgres_fdw` extensions to open a new connection back to the database and execute the transaction independently.

### 2. SYSDATE
Oracle uses `SYSDATE`.
*Solution:* Ora2Pg translates this to `LOCALTIMESTAMP` or `CURRENT_TIMESTAMP`.

### 3. DUAL Table
Oracle requires `FROM DUAL` for expressions (`SELECT 1 FROM DUAL`).
*Solution:* Ora2Pg simply removes `FROM DUAL` because PostgreSQL allows `SELECT 1;`.

### 4. ROWNUM
Oracle uses `WHERE ROWNUM <= 10` for pagination.
*Solution:* Ora2Pg translates this to PostgreSQL's standard `LIMIT 10`.

### 5. Sequences
Oracle sequences are fetched using `seq.NEXTVAL`.
*Solution:* Ora2Pg uses `nextval('seq')`.

---

## 17.7 Automating the Project

Ora2Pg provides a script `export_schema.sh` when you initialize a project using `--init_project`. Running this script automates exporting everything in the correct order.

```bash
cd /home/postgres/migration_project
./export_schema.sh

# It generates an import script. Run it carefully after reviewing.
./import_all.sh -d hr_db -o postgres -h localhost
```

---

## 17.8 Chapter Summary

| Oracle Feature | PostgreSQL Translation (via Ora2Pg) | Manual Intervention Needed? |
|----------------|-------------------------------------|-----------------------------|
| Packages | Individual Functions inside a Schema | Minor (review package state variables) |
| `NUMBER` | `NUMERIC` | No |
| `VARCHAR2` | `VARCHAR` | No |
| `SYSDATE` | `CURRENT_TIMESTAMP` | No |
| Autonomous Txns | Uses `dblink` connection | Yes (Architecture review recommended) |
| Optimizer Hints | Ignored (PostgreSQL doesn't support them) | Yes (Rewrite slow queries) |

---

*Next Chapter: [Chapter 18 — AWS RDS for PostgreSQL](./Chapter-18-AWS-RDS-for-PostgreSQL.md)*
