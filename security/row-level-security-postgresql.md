# Row-Level Security (RLS) in PostgreSQL

> **Versions:** PostgreSQL 9.5 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17

## Overview

**Row-Level Security (RLS)** restricts which rows a user can see or modify, based on policies defined on the table. This provides fine-grained access control beyond table-level `GRANT` permissions — essential for multi-tenant applications and compliance requirements.

## Prerequisites

- PostgreSQL 9.5 or higher installed
- Superuser access to create roles and enable RLS

## Setup

```sql
-- Create test roles
CREATE ROLE admin_user LOGIN PASSWORD 'admin123';
CREATE ROLE user_alice LOGIN PASSWORD 'alice123';
CREATE ROLE user_bob LOGIN PASSWORD 'bob123';

-- Create a multi-tenant table
DROP TABLE IF EXISTS documents;
CREATE TABLE documents (
    id         SERIAL PRIMARY KEY,
    owner      TEXT NOT NULL,
    title      TEXT NOT NULL,
    content    TEXT,
    visibility TEXT NOT NULL DEFAULT 'private'  -- 'private' or 'public'
);

-- Insert sample data
INSERT INTO documents (owner, title, content, visibility) VALUES
('alice', 'Project Plan',       'Q1 roadmap details',      'private'),
('alice', 'Meeting Notes',      'Weekly sync notes',       'public'),
('bob',   'Budget Report',      'FY2024 budget breakdown', 'private'),
('bob',   'Company Newsletter', 'March 2024 edition',      'public'),
('alice', 'Performance Review', 'Confidential review',     'private');

-- Grant table access to all users
GRANT SELECT, INSERT, UPDATE, DELETE ON documents TO user_alice, user_bob, admin_user;
GRANT USAGE, SELECT ON SEQUENCE documents_id_seq TO user_alice, user_bob;
```

## Step 1: Enable RLS on the Table

```sql
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
```

> **Important:** After enabling RLS, all rows are hidden from non-superuser roles by default (unless they are the table owner). You must create policies to grant access.

## Step 2: Create Policies

### Policy: Users See Only Their Own Rows

```sql
CREATE POLICY own_documents ON documents
    FOR ALL
    USING (owner = current_user)
    WITH CHECK (owner = current_user);
```

- **USING** — Controls which rows are visible (SELECT, UPDATE, DELETE)
- **WITH CHECK** — Controls which rows can be inserted or updated

### Test It

```sql
-- As alice: sees only her own documents
SET ROLE user_alice;
SELECT * FROM documents;
```

**Output:**
```
 id | owner |      title       |       content        | visibility
----+-------+------------------+----------------------+------------
  1 | alice | Project Plan     | Q1 roadmap details   | private
  2 | alice | Meeting Notes    | Weekly sync notes    | public
  5 | alice | Performance Review| Confidential review | private
```

```sql
-- As bob: sees only his own documents
SET ROLE user_bob;
SELECT * FROM documents;
```

**Output:**
```
 id | owner |       title        |        content         | visibility
----+-------+--------------------+------------------------+------------
  3 | bob   | Budget Report      | FY2024 budget breakdown| private
  4 | bob   | Company Newsletter | March 2024 edition     | public
```

## Step 3: Allow Access to Public Documents

```sql
-- Reset to superuser
RESET ROLE;

-- Add a policy for public documents
CREATE POLICY public_documents ON documents
    FOR SELECT
    USING (visibility = 'public');
```

Now users can see their own documents AND any public documents:

```sql
SET ROLE user_alice;
SELECT * FROM documents;
```

**Output:**
```
 id | owner |       title        |        content         | visibility
----+-------+--------------------+------------------------+------------
  1 | alice | Project Plan       | Q1 roadmap details     | private
  2 | alice | Meeting Notes      | Weekly sync notes      | public
  4 | bob   | Company Newsletter | March 2024 edition     | public
  5 | alice | Performance Review | Confidential review    | private
```

## Step 4: Admin Bypass Policy

Grant an admin role full access:

```sql
RESET ROLE;

CREATE POLICY admin_all ON documents
    FOR ALL
    TO admin_user
    USING (true)
    WITH CHECK (true);
```

```sql
SET ROLE admin_user;
SELECT * FROM documents;
-- Returns ALL 5 rows
```

## Policies by DML Operation

You can create separate policies for each operation:

```sql
-- SELECT only
CREATE POLICY select_policy ON documents
    FOR SELECT
    USING (owner = current_user OR visibility = 'public');

-- INSERT only
CREATE POLICY insert_policy ON documents
    FOR INSERT
    WITH CHECK (owner = current_user);

-- UPDATE only
CREATE POLICY update_policy ON documents
    FOR UPDATE
    USING (owner = current_user)
    WITH CHECK (owner = current_user);

-- DELETE only
CREATE POLICY delete_policy ON documents
    FOR DELETE
    USING (owner = current_user);
```

## Force RLS for Table Owners

By default, the table owner bypasses RLS. To enforce RLS on the owner:

```sql
ALTER TABLE documents FORCE ROW LEVEL SECURITY;
```

## View Existing Policies

```sql
SELECT
    policyname,
    tablename,
    cmd,
    roles,
    qual AS using_expression,
    with_check
FROM pg_policies
WHERE tablename = 'documents';
```

## Drop a Policy

```sql
DROP POLICY IF EXISTS own_documents ON documents;
```

## Practical Pattern: Multi-Tenant with app.tenant_id

For web applications where the tenant is set per session:

```sql
-- Create the table
CREATE TABLE tenant_data (
    id        SERIAL PRIMARY KEY,
    tenant_id INTEGER NOT NULL,
    data      TEXT
);

ALTER TABLE tenant_data ENABLE ROW LEVEL SECURITY;

-- Policy using a session variable
CREATE POLICY tenant_isolation ON tenant_data
    FOR ALL
    USING (tenant_id = current_setting('app.tenant_id')::integer)
    WITH CHECK (tenant_id = current_setting('app.tenant_id')::integer);

-- Application sets the tenant context per request
SET app.tenant_id = '42';
SELECT * FROM tenant_data;  -- Only sees tenant 42's rows
```

## Notes

- RLS is **off** by default. You must explicitly `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`.
- Superusers and table owners **bypass** RLS unless `FORCE ROW LEVEL SECURITY` is set.
- Multiple policies on the same table are combined with **OR** (permissive policies) unless you use `RESTRICTIVE` policies (PostgreSQL 10+).
- RLS does not protect against **side-channel attacks** — e.g., error messages or execution time leaks may reveal data existence.
- Always test RLS policies with `SET ROLE` to verify behavior from each user's perspective.
- **Performance:** RLS adds filter conditions to every query. Ensure indexed columns are used in `USING` clauses.

## See Also

- [Roles and Privileges in PostgreSQL](../security/roles-privileges-postgresql.md)
- [pg_hba.conf Configuration Guide](../security/pg-hba-conf-guide.md)
- [Row Security Policies — PostgreSQL Documentation](https://www.postgresql.org/docs/16/ddl-rowsecurity.html)
