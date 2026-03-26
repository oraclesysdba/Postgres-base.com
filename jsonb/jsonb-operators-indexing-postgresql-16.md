# JSONB Operators and Indexing in PostgreSQL 16

> **Versions:** PostgreSQL 12 | 13 | 14 | 15 | 16 | 17

## Overview

PostgreSQL's **JSONB** data type stores JSON data in a decomposed binary format, enabling efficient querying, indexing, and manipulation. This article covers the full range of JSONB operators, functions, and indexing strategies available in PostgreSQL 16, with practical examples you can run immediately.

## Prerequisites

- PostgreSQL 12 or higher installed (examples tested on PostgreSQL 16)
- A database with superuser or table-owner access
- Basic familiarity with JSON structure

## Setup

Create a sample table and populate it with test data:

```sql
DROP TABLE IF EXISTS products;

CREATE TABLE products (
    id          SERIAL PRIMARY KEY,
    name        TEXT NOT NULL,
    attributes  JSONB NOT NULL DEFAULT '{}'
);

INSERT INTO products (name, attributes) VALUES
('Laptop Pro 16',    '{"brand": "TechCo", "specs": {"ram": 32, "storage": 512, "cpu": "i9"}, "tags": ["ultrabook", "professional"], "price": 2499.99, "in_stock": true}'),
('Budget Laptop',    '{"brand": "ValueTech", "specs": {"ram": 8, "storage": 256, "cpu": "i5"}, "tags": ["budget", "student"], "price": 599.99, "in_stock": true}'),
('Gaming Desktop',   '{"brand": "GameForce", "specs": {"ram": 64, "storage": 2048, "cpu": "Ryzen 9"}, "tags": ["gaming", "desktop", "high-end"], "price": 3499.99, "in_stock": false}'),
('Tablet X',         '{"brand": "TechCo", "specs": {"ram": 6, "storage": 128, "cpu": "A15"}, "tags": ["tablet", "portable"], "price": 799.99, "in_stock": true}'),
('Workstation Z',    '{"brand": "ProBuild", "specs": {"ram": 128, "storage": 4096, "cpu": "Xeon"}, "tags": ["workstation", "enterprise"], "price": 5999.99, "in_stock": true}');
```

## JSONB Extraction Operators

### Arrow Operators: `->` and `->>`

The `->` operator returns a JSONB element; `->>` returns it as **text**.

```sql
-- Extract as JSONB (preserves type)
SELECT name, attributes -> 'brand' AS brand_jsonb
FROM products;
```

**Output:**
```
      name       | brand_jsonb
-----------------+-------------
 Laptop Pro 16   | "TechCo"
 Budget Laptop   | "ValueTech"
 Gaming Desktop  | "GameForce"
 Tablet X        | "TechCo"
 Workstation Z   | "ProBuild"
```

```sql
-- Extract as text (strips quotes)
SELECT name, attributes ->> 'brand' AS brand_text
FROM products;
```

**Output:**
```
      name       | brand_text
-----------------+------------
 Laptop Pro 16   | TechCo
 Budget Laptop   | ValueTech
 Gaming Desktop  | GameForce
 Tablet X        | TechCo
 Workstation Z   | ProBuild
```

### Path Extraction: `#>` and `#>>`

Navigate nested structures using a text-array path.

```sql
-- Get nested "ram" as JSONB
SELECT name, attributes #> '{specs, ram}' AS ram_jsonb
FROM products;

-- Get nested "ram" as text
SELECT name, attributes #>> '{specs, ram}' AS ram_text
FROM products;
```

**Output (text version):**
```
      name       | ram_text
-----------------+----------
 Laptop Pro 16   | 32
 Budget Laptop   | 8
 Gaming Desktop  | 64
 Tablet X        | 6
 Workstation Z   | 128
```

## JSONB Containment and Existence Operators

### Containment: `@>` and `<@`

Check if one JSONB value contains another.

```sql
-- Find products from brand "TechCo"
SELECT name, attributes ->> 'brand' AS brand
FROM products
WHERE attributes @> '{"brand": "TechCo"}';
```

**Output:**
```
     name      | brand
---------------+--------
 Laptop Pro 16 | TechCo
 Tablet X      | TechCo
```

```sql
-- Containment with nested values
SELECT name
FROM products
WHERE attributes @> '{"specs": {"cpu": "i9"}}';
```

**Output:**
```
     name
---------------
 Laptop Pro 16
```

### Key Existence: `?`, `?|`, `?&`

```sql
-- Does the key "price" exist?
SELECT name FROM products
WHERE attributes ? 'price';

-- Does ANY of these keys exist?
SELECT name FROM products
WHERE attributes ?| ARRAY['discount', 'price'];

-- Do ALL of these keys exist?
SELECT name FROM products
WHERE attributes ?& ARRAY['brand', 'price', 'in_stock'];
```

## JSONB Modification Operators

### Concatenation: `||`

Merge two JSONB values. The right-hand side wins on conflict.

```sql
SELECT name,
       attributes || '{"warranty": "2 years", "price": 1999.99}'::jsonb AS updated
FROM products
WHERE id = 1;
```

> **Note:** The `price` key is overwritten by the right-hand value.

### Key Deletion: `-`

```sql
-- Remove a top-level key
SELECT attributes - 'in_stock' AS without_stock
FROM products
WHERE id = 1;

-- Remove multiple keys
SELECT attributes - ARRAY['in_stock', 'tags'] AS minimal
FROM products
WHERE id = 1;
```

### Path Deletion: `#-`

Remove a nested key by path.

```sql
-- Remove nested "cpu" key from specs
SELECT attributes #- '{specs, cpu}' AS no_cpu
FROM products
WHERE id = 1;
```

## JSONB Functions

### jsonb_set and jsonb_insert

```sql
-- Update a nested value
SELECT jsonb_set(
    attributes,
    '{specs, ram}',
    '64'::jsonb
) AS upgraded
FROM products
WHERE id = 1;

-- Insert a new nested key (create_if_missing = true by default)
SELECT jsonb_set(
    attributes,
    '{specs, gpu}',
    '"RTX 4090"'::jsonb,
    true
) AS with_gpu
FROM products
WHERE id = 1;
```

### jsonb_each and jsonb_each_text

Expand top-level keys into rows.

```sql
SELECT p.name, kv.key, kv.value
FROM products p,
     jsonb_each(p.attributes) AS kv
WHERE p.id = 1;
```

**Output:**
```
     name      |   key    |                          value
---------------+----------+---------------------------------------------------------
 Laptop Pro 16 | brand    | "TechCo"
 Laptop Pro 16 | in_stock | true
 Laptop Pro 16 | price    | 2499.99
 Laptop Pro 16 | specs    | {"cpu": "i9", "ram": 32, "storage": 512}
 Laptop Pro 16 | tags     | ["ultrabook", "professional"]
```

### jsonb_array_elements

Unnest a JSONB array.

```sql
SELECT p.name, tag.value AS tag
FROM products p,
     jsonb_array_elements_text(p.attributes -> 'tags') AS tag
WHERE p.id = 3;
```

**Output:**
```
      name      |   tag
----------------+----------
 Gaming Desktop | gaming
 Gaming Desktop | desktop
 Gaming Desktop | high-end
```

### jsonb_object_keys

```sql
SELECT jsonb_object_keys(attributes) AS key
FROM products
WHERE id = 1;
```

### jsonb_typeof

```sql
SELECT
    jsonb_typeof(attributes -> 'brand')    AS brand_type,
    jsonb_typeof(attributes -> 'price')    AS price_type,
    jsonb_typeof(attributes -> 'tags')     AS tags_type,
    jsonb_typeof(attributes -> 'in_stock') AS stock_type,
    jsonb_typeof(attributes -> 'specs')    AS specs_type
FROM products
WHERE id = 1;
```

**Output:**
```
 brand_type | price_type | tags_type | stock_type | specs_type
------------+------------+-----------+------------+------------
 string     | number     | array     | boolean    | object
```

### jsonb_strip_nulls

```sql
SELECT jsonb_strip_nulls('{"a": 1, "b": null, "c": {"d": null, "e": 2}}'::jsonb);
```

**Output:**
```
 jsonb_strip_nulls
-------------------
 {"a": 1, "c": {"e": 2}}
```

## Aggregation: jsonb_agg and jsonb_object_agg

```sql
-- Aggregate all product names into a JSON array
SELECT jsonb_agg(name) AS all_products
FROM products;

-- Build a JSON object mapping name -> price
SELECT jsonb_object_agg(name, attributes -> 'price') AS price_map
FROM products;
```

## SQL/JSON Path Queries (PostgreSQL 12+)

PostgreSQL 12 introduced **SQL/JSON path language** for powerful JSONB querying.

### jsonb_path_query

```sql
-- Extract all RAM values
SELECT jsonb_path_query(attributes, '$.specs.ram') AS ram
FROM products;

-- Extract tags array elements
SELECT name, jsonb_path_query(attributes, '$.tags[*]') AS tag
FROM products
WHERE id = 1;
```

### jsonb_path_exists

```sql
-- Find products with RAM > 16
SELECT name
FROM products
WHERE jsonb_path_exists(attributes, '$.specs ? (@.ram > 16)');
```

**Output:**
```
      name
-----------------
 Laptop Pro 16
 Gaming Desktop
 Workstation Z
```

### jsonb_path_match

```sql
-- Boolean path predicate
SELECT name
FROM products
WHERE jsonb_path_match(attributes, '$.price > 1000');
```

### Filtering with Path Variables

```sql
-- Use variables in path expressions
SELECT name
FROM products
WHERE jsonb_path_exists(
    attributes,
    '$.specs ? (@.ram >= $min_ram)',
    '{"min_ram": 32}'
);
```

**Output:**
```
      name
-----------------
 Laptop Pro 16
 Gaming Desktop
 Workstation Z
```

## JSONB Subscripting (PostgreSQL 14+)

PostgreSQL 14 introduced **subscript syntax** for JSONB — enabling direct bracket access.

```sql
-- Read via subscript
SELECT attributes['brand'] AS brand
FROM products
WHERE id = 1;

-- Nested subscript
SELECT attributes['specs']['ram'] AS ram
FROM products;
```

> **Note:** Subscript access was introduced in **PostgreSQL 14**. Earlier versions must use `->` operators.

### UPDATE with Subscript

```sql
-- Direct update via subscript (PostgreSQL 14+)
UPDATE products
SET attributes['specs']['ram'] = '64'
WHERE id = 2;
```

## Indexing JSONB

### GIN Index (General Inverted Index)

A GIN index is the most common index type for JSONB. It supports the `@>`, `?`, `?|`, and `?&` operators.

```sql
-- Default GIN index (supports all operators)
CREATE INDEX idx_products_attributes_gin
ON products USING GIN (attributes);

-- Query that uses the GIN index
EXPLAIN (COSTS OFF)
SELECT * FROM products
WHERE attributes @> '{"brand": "TechCo"}';
```

**Output:**
```
                      QUERY PLAN
------------------------------------------------------
 Bitmap Heap Scan on products
   Recheck Cond: (attributes @> '{"brand": "TechCo"}'::jsonb)
   ->  Bitmap Index Scan on idx_products_attributes_gin
         Index Cond: (attributes @> '{"brand": "TechCo"}'::jsonb)
```

### GIN jsonb_path_ops

A smaller, faster index that **only** supports `@>` containment.

```sql
CREATE INDEX idx_products_attributes_path
ON products USING GIN (attributes jsonb_path_ops);
```

> **Tip:** Use `jsonb_path_ops` when you only need containment queries (`@>`). It produces a significantly smaller index than the default GIN opclass.

### B-Tree Index on Extracted Values

For exact-match or range queries on specific keys, a B-Tree index on an extracted expression is optimal.

```sql
-- Index on extracted "brand" text
CREATE INDEX idx_products_brand
ON products ((attributes ->> 'brand'));

-- Query that uses it
SELECT * FROM products
WHERE attributes ->> 'brand' = 'TechCo';

-- Index on extracted numeric price (cast required)
CREATE INDEX idx_products_price
ON products (((attributes ->> 'price')::numeric));

-- Range query
SELECT name, attributes ->> 'price' AS price
FROM products
WHERE (attributes ->> 'price')::numeric > 1000
ORDER BY (attributes ->> 'price')::numeric;
```

### Hash Index on Extracted Key

Use for equality-only lookups when a B-Tree is unnecessary.

```sql
CREATE INDEX idx_products_brand_hash
ON products USING HASH ((attributes ->> 'brand'));
```

## Indexing Strategy Summary

| Index Type | Supported Operators | Size | Best For |
|---|---|---|---|
| GIN (default) | `@>`, `?`, `?|`, `?&` | Larger | General JSONB queries |
| GIN (jsonb_path_ops) | `@>` only | Smaller | Containment-only queries |
| B-Tree (expression) | `=`, `<`, `>`, `BETWEEN` | Medium | Exact match / range on specific keys |
| Hash (expression) | `=` only | Small | High-volume equality lookups |

## Notes

- **JSONB vs JSON:** Always prefer `JSONB` over `JSON`. JSONB is parsed on input, stored in binary form, and supports indexing. `JSON` stores raw text and does not support indexing.
- **Subscript syntax** (bracket notation) was introduced in **PostgreSQL 14**. Use `->` / `->>` for earlier versions.
- **SQL/JSON path language** was introduced in **PostgreSQL 12**.
- **GIN indexes** do not support ordering — you cannot use them for `ORDER BY`. Use a B-Tree expression index if sorting on a JSONB field is needed.
- **Containment queries** with `@>` are the fastest indexed JSONB operations. Design your data model and queries around this when possible.
- **Casting:** When extracting numeric or boolean values with `->>`, remember the result is **text** — cast explicitly: `(attributes ->> 'price')::numeric`.

## See Also

- [JSON/JSONB Data Types — PostgreSQL Documentation](https://www.postgresql.org/docs/16/datatype-json.html)
- [JSON Functions and Operators — PostgreSQL Documentation](https://www.postgresql.org/docs/16/functions-json.html)
- [GIN Indexes — PostgreSQL Documentation](https://www.postgresql.org/docs/16/gin.html)
- [SQL/JSON Path Language — PostgreSQL Documentation](https://www.postgresql.org/docs/16/functions-json.html#FUNCTIONS-SQLJSON-PATH)
