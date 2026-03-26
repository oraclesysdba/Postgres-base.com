# Chapter 8: User and Role Management

---

**PostgreSQL DBA Complete Guide**
*Author: Samson J — [LinkedIn Profile](https://www.linkedin.com/in/samson-j-997403234)*

---

## 8.1 Creating and Managing Roles

In PostgreSQL, **there is no distinction between "users" and "groups"** — they are all **roles**. A role with the `LOGIN` attribute is a user; a role without `LOGIN` is a group.

### Role Hierarchy Diagram

```
┌─────────────────────────────────────────────────────────┐
│                    PostgreSQL Roles                       │
│                                                          │
│  ┌──────────────┐     ┌──────────────┐                  │
│  │   Superuser   │     │   Role with  │                  │
│  │   (postgres)  │     │   LOGIN      │ ← "User"        │
│  └──────────────┘     └──────────────┘                  │
│                                                          │
│  ┌──────────────┐     ┌──────────────┐                  │
│  │   Role       │     │   Role with  │                  │
│  │   (no LOGIN) │ ←   │   NOLOGIN    │ ← "Group"       │
│  └──────────┬───┘     └──────────────┘                  │
│             │                                            │
│     Members inherit privileges:                          │
│     GRANT role_name TO user_name;                       │
└─────────────────────────────────────────────────────────┘
```

> **💡 Oracle DBA Tip:** Oracle has separate `CREATE USER` and `CREATE ROLE` commands. In PostgreSQL, `CREATE USER` is just an alias for `CREATE ROLE ... WITH LOGIN`. PostgreSQL roles work similarly to Oracle roles for privilege grouping.

### Creating Roles (Users)

```sql
-- Create a basic user (role with login)
CREATE ROLE app_user WITH LOGIN PASSWORD 'SecureP@ss123';

-- Equivalent (CREATE USER is an alias)
CREATE USER app_user WITH PASSWORD 'SecureP@ss123';

-- Create user with full options
CREATE ROLE dba_admin WITH
    LOGIN
    PASSWORD 'DBA_Str0ng!'
    SUPERUSER
    CREATEDB
    CREATEROLE
    REPLICATION
    VALID UNTIL '2026-12-31'
    CONNECTION LIMIT 5;

-- Create application user (limited privileges)
CREATE ROLE web_app WITH
    LOGIN
    PASSWORD 'WebApp2024!'
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    CONNECTION LIMIT 50
    VALID UNTIL '2025-06-30';

-- Create read-only role (group — no login)
CREATE ROLE readonly NOLOGIN;

-- Create read-write role (group — no login)
CREATE ROLE readwrite NOLOGIN;
```

### Role Attributes

| Attribute | Description | Default |
|-----------|-------------|---------|
| `LOGIN` / `NOLOGIN` | Can log in | NOLOGIN |
| `SUPERUSER` / `NOSUPERUSER` | Full privileges | NOSUPERUSER |
| `CREATEDB` / `NOCREATEDB` | Can create databases | NOCREATEDB |
| `CREATEROLE` / `NOCREATEROLE` | Can create other roles | NOCREATEROLE |
| `REPLICATION` / `NOREPLICATION` | Can initiate streaming replication | NOREPLICATION |
| `INHERIT` / `NOINHERIT` | Inherits granted role privileges | INHERIT |
| `PASSWORD 'xxx'` | Set password | None |
| `VALID UNTIL 'date'` | Password expiry | None (no expiry) |
| `CONNECTION LIMIT n` | Max concurrent connections | -1 (unlimited) |
| `BYPASSRLS` / `NOBYPASSRLS` | Bypass Row Level Security | NOBYPASSRLS |

### Managing Roles

```sql
-- Alter a role
ALTER ROLE app_user WITH PASSWORD 'NewP@ss456';
ALTER ROLE app_user VALID UNTIL '2025-12-31';
ALTER ROLE app_user CONNECTION LIMIT 100;
ALTER ROLE app_user SET work_mem = '128MB';    -- Per-role setting

-- Rename a role
ALTER ROLE old_name RENAME TO new_name;

-- Drop a role
DROP ROLE app_user;  -- Fails if role owns objects

-- Reassign owned objects before dropping
REASSIGN OWNED BY app_user TO postgres;
DROP OWNED BY app_user;
DROP ROLE app_user;

-- List all roles
\du
SELECT rolname, rolsuper, rolinherit, rolcreatedb, rolcreaterole, rolcanlogin, rolconnlimit
FROM pg_roles ORDER BY rolname;
```

---

## 8.2 Privileges and Permission Management

### PostgreSQL Privilege Types

| Privilege | Applicable To | Description |
|-----------|---------------|-------------|
| `SELECT` | Tables, Views, Sequences | Read data |
| `INSERT` | Tables | Insert data |
| `UPDATE` | Tables, Sequences | Modify data |
| `DELETE` | Tables | Delete data |
| `TRUNCATE` | Tables | Truncate table |
| `REFERENCES` | Tables | Create foreign key |
| `TRIGGER` | Tables | Create trigger |
| `CREATE` | Databases, Schemas | Create objects |
| `CONNECT` | Databases | Connect to database |
| `TEMPORARY` | Databases | Create temp tables |
| `EXECUTE` | Functions, Procedures | Execute functions |
| `USAGE` | Schemas, Sequences, Types | Access objects in schema |
| `ALL PRIVILEGES` | All | Grant all applicable privileges |

### Granting Privileges

```sql
-- GRANT on tables
GRANT SELECT ON employees TO readonly;
GRANT SELECT, INSERT, UPDATE, DELETE ON employees TO readwrite;
GRANT ALL PRIVILEGES ON employees TO dba_admin;

-- GRANT on all tables in a schema
GRANT SELECT ON ALL TABLES IN SCHEMA public TO readonly;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO readwrite;

-- GRANT on schemas (required to access objects in a schema!)
GRANT USAGE ON SCHEMA hr TO app_user;
GRANT CREATE ON SCHEMA hr TO developer;
GRANT ALL ON SCHEMA hr TO dba_admin;

-- GRANT on sequences
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO readwrite;

-- GRANT on databases
GRANT CONNECT ON DATABASE production_db TO app_user;
GRANT CREATE ON DATABASE production_db TO developer;

-- GRANT on functions
GRANT EXECUTE ON FUNCTION calculate_salary(INTEGER) TO app_user;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO readwrite;

-- GRANT role membership (role-based access control)
GRANT readonly TO report_user;     -- report_user inherits readonly privileges
GRANT readwrite TO app_user;       -- app_user inherits readwrite privileges
GRANT readwrite TO developer;

-- GRANT with GRANT OPTION (can re-grant to others)
GRANT SELECT ON employees TO team_lead WITH GRANT OPTION;
```

### Revoking Privileges

```sql
-- REVOKE specific privilege
REVOKE INSERT ON employees FROM app_user;

-- REVOKE all privileges
REVOKE ALL PRIVILEGES ON employees FROM app_user;

-- REVOKE role membership
REVOKE readwrite FROM app_user;

-- REVOKE from public (important for security!)
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON DATABASE production_db FROM PUBLIC;
```

### Viewing Privileges

```sql
-- View table privileges
\dp employees
-- Or
SELECT grantee, privilege_type, is_grantable
FROM information_schema.table_privileges
WHERE table_name = 'employees';

-- View role memberships
SELECT
    r.rolname AS role,
    m.rolname AS member,
    g.rolname AS grantor,
    admin_option
FROM pg_auth_members am
JOIN pg_roles r ON r.oid = am.roleid
JOIN pg_roles m ON m.oid = am.member
JOIN pg_roles g ON g.oid = am.grantor;
```

---

## 8.3 Default Privileges

Default privileges apply to **future objects** created in a schema:

```sql
-- Future tables created by app_owner will automatically grant SELECT to readonly
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA public
GRANT SELECT ON TABLES TO readonly;

-- Future tables auto-grant CRUD to readwrite
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA public
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO readwrite;

-- Future sequences auto-grant usage
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA public
GRANT USAGE, SELECT ON SEQUENCES TO readwrite;

-- Future functions auto-grant execute
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA public
GRANT EXECUTE ON FUNCTIONS TO readwrite;

-- View default privileges
\ddp
-- Or
SELECT * FROM pg_default_acl;
```

> **💡 Oracle DBA Tip:** Oracle doesn't have default privileges. In Oracle, you typically grant privileges through roles. PostgreSQL's default privileges eliminate the need to manually grant permissions every time a new table is created.

---

## 8.4 Security Best Practices

### 1. Principle of Least Privilege

```sql
-- Create application roles with minimal privileges
CREATE ROLE app_readonly NOLOGIN;
GRANT CONNECT ON DATABASE production TO app_readonly;
GRANT USAGE ON SCHEMA public TO app_readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO app_readonly;

CREATE ROLE app_readwrite NOLOGIN;
GRANT CONNECT ON DATABASE production TO app_readwrite;
GRANT USAGE ON SCHEMA public TO app_readwrite;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_readwrite;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO app_readwrite;

-- Assign users to roles
CREATE USER report_user WITH LOGIN PASSWORD 'SecurePass123';
GRANT app_readonly TO report_user;

CREATE USER web_app WITH LOGIN PASSWORD 'SecurePass456';
GRANT app_readwrite TO web_app;
```

### 2. Restrict Public Schema

```sql
-- PostgreSQL 15+ changed defaults: public schema no longer grants CREATE to PUBLIC
-- For older versions, restrict manually:
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON DATABASE production FROM PUBLIC;
```

### 3. Password Management

```sql
-- Use scram-sha-256 authentication
ALTER SYSTEM SET password_encryption = 'scram-sha-256';
SELECT pg_reload_conf();

-- Set password expiry
ALTER ROLE app_user VALID UNTIL '2025-12-31';

-- Check password expiry
SELECT rolname, rolvaliduntil FROM pg_roles WHERE rolcanlogin = true;

-- Use .pgpass file instead of storing passwords in scripts
-- ~/.pgpass format: hostname:port:database:username:password
```

### 4. Separate Superuser and Application Accounts

```sql
-- NEVER use postgres superuser for applications
-- Create a dedicated DBA account instead of using postgres
CREATE ROLE dba_user WITH LOGIN PASSWORD 'DBA_Pass!' SUPERUSER;

-- Application should use non-superuser accounts
CREATE ROLE application WITH LOGIN PASSWORD 'App_Pass!' NOSUPERUSER;
```

---

## 8.5 Object-Level Privileges

### Column-Level Privileges

```sql
-- Grant SELECT on specific columns only
GRANT SELECT (emp_id, first_name, last_name, department_id) ON employees TO hr_viewer;

-- Deny salary column access
-- (Grant everything except salary)
GRANT SELECT (emp_id, first_name, last_name, email, hire_date, department_id)
ON employees TO hr_viewer;
```

### Row-Level Security (RLS)

```sql
-- Enable RLS
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;

-- Policy: Each department manager sees only their department
CREATE POLICY dept_policy ON employees
    FOR ALL
    USING (department_id = current_setting('app.dept_id')::int);

-- Policy: Users can only see active employees
CREATE POLICY active_only ON employees
    FOR SELECT
    USING (is_active = true);

-- Check policies
\d employees
SELECT * FROM pg_policies WHERE tablename = 'employees';
```

---

## 8.6 Managing Access to Tables, Views, Sequences, Functions

### Complete RBAC Setup Example

```sql
-- ============================================================
-- Enterprise RBAC Setup for PostgreSQL
-- ============================================================

-- 1. Create Roles (Groups)
CREATE ROLE app_admin NOLOGIN;         -- Full access
CREATE ROLE app_readwrite NOLOGIN;     -- Read/Write
CREATE ROLE app_readonly NOLOGIN;      -- Read only
CREATE ROLE app_reporting NOLOGIN;     -- Reporting access

-- 2. Create Schema
CREATE SCHEMA IF NOT EXISTS app;

-- 3. Grant Schema Access
GRANT USAGE ON SCHEMA app TO app_admin, app_readwrite, app_readonly, app_reporting;
GRANT CREATE ON SCHEMA app TO app_admin;

-- 4. Grant Table Privileges
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA app TO app_admin;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA app TO app_readwrite;
GRANT SELECT ON ALL TABLES IN SCHEMA app TO app_readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA app TO app_reporting;

-- 5. Grant Sequence Privileges
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA app TO app_admin;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA app TO app_readwrite;

-- 6. Grant Function Execute Privileges
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO app_admin;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO app_readwrite;

-- 7. Set Default Privileges for Future Objects
ALTER DEFAULT PRIVILEGES IN SCHEMA app
GRANT ALL ON TABLES TO app_admin;

ALTER DEFAULT PRIVILEGES IN SCHEMA app
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_readwrite;

ALTER DEFAULT PRIVILEGES IN SCHEMA app
GRANT SELECT ON TABLES TO app_readonly;

ALTER DEFAULT PRIVILEGES IN SCHEMA app
GRANT USAGE, SELECT ON SEQUENCES TO app_readwrite;

ALTER DEFAULT PRIVILEGES IN SCHEMA app
GRANT EXECUTE ON FUNCTIONS TO app_readwrite;

-- 8. Create Users and Assign Roles
CREATE USER admin_samson WITH LOGIN PASSWORD 'Admin_Pass1!';
GRANT app_admin TO admin_samson;

CREATE USER app_service WITH LOGIN PASSWORD 'App_Pass1!';
GRANT app_readwrite TO app_service;

CREATE USER report_user WITH LOGIN PASSWORD 'Report_Pass1!';
GRANT app_readonly TO report_user;

-- 9. Verify
\du
\dp app.*
```

---

## 8.7 Chapter Summary

| Concept | PostgreSQL | Oracle |
|---------|------------|--------|
| Users | `CREATE ROLE ... WITH LOGIN` | `CREATE USER` |
| Groups/Roles | `CREATE ROLE ... NOLOGIN` | `CREATE ROLE` |
| Grant Privileges | `GRANT ... ON ... TO role` | Same syntax |
| Default Privileges | `ALTER DEFAULT PRIVILEGES` | Not available |
| Row-Level Security | Native RLS with policies | VPD (Virtual Private Database) |
| Password Encryption | scram-sha-256 | Profile + Password Verify Function |
| Privilege Inheritance | `INHERIT` attribute | `SET ROLE` |

---

*Next Chapter: [Chapter 9 — Backup & Recovery Techniques](./Chapter-09-Backup-and-Recovery.md)*
