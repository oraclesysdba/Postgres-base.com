/**
 * postgres-base — Main Application Logic
 * Shared across all pages: categories data, header behavior, search, mobile nav
 */

// ============================
// Site-wide Article & Category Data
// ============================
const CATEGORIES = [
    {
        id: 'sql', title: 'SQL', icon: '📊', color: 'blue',
        desc: 'SELECT, JOINs, Window Functions, CTEs, Set Operators, DML',
        articles: [
            { slug: 'window-functions-in-postgresql', title: 'Window Functions in PostgreSQL', file: 'sql/window-functions-in-postgresql.md', tags: ['9.6','10','11','12','13','14','15','16','17'], date: '2026-03-25' },
            { slug: 'common-table-expressions-postgresql', title: 'Common Table Expressions (CTEs)', file: 'sql/common-table-expressions-postgresql.md', tags: ['9.6+'], date: '2026-03-25' },
        ]
    },
    {
        id: 'plpgsql', title: 'PL/pgSQL', icon: '⚙️', color: 'purple',
        desc: 'Functions, Procedures, Triggers, Cursors, Exception Handling',
        articles: [
            { slug: 'plpgsql-functions-procedures', title: 'Functions & Procedures in PL/pgSQL', file: 'plpgsql/plpgsql-functions-procedures.md', tags: ['11+'], date: '2026-03-25' },
        ]
    },
    {
        id: 'dba', title: 'DBA / Miscellaneous', icon: '🔧', color: 'orange',
        desc: 'VACUUM, Autovacuum, Bloat, Roles, Tablespaces, Monitoring',
        articles: [
            { slug: 'vacuum-autovacuum-guide', title: 'VACUUM & Autovacuum Complete Guide', file: 'dba/vacuum-autovacuum-guide.md', tags: ['13+'], date: '2026-03-25' },
        ]
    },
    {
        id: 'replication', title: 'Replication', icon: '🔄', color: 'green',
        desc: 'Streaming Replication, Logical Replication, Patroni, pg_basebackup',
        articles: [
            { slug: 'streaming-replication-postgresql-16', title: 'Streaming Replication Setup in PostgreSQL 16', file: 'replication/streaming-replication-postgresql-16.md', tags: ['14','15','16'], date: '2026-03-25' },
        ]
    },
    {
        id: 'partitioning', title: 'Partitioning', icon: '📦', color: 'yellow',
        desc: 'Range, List, Hash Partitioning, pg_partman',
        articles: []
    },
    {
        id: 'backup', title: 'Backup & Recovery', icon: '💾', color: 'red',
        desc: 'pg_dump, pg_restore, pg_basebackup, PITR, pg_rewind',
        articles: [
            { slug: 'backup-recovery-guide', title: 'Backup & Recovery with pg_dump and PITR', file: 'backup-recovery/backup-recovery-guide.md', tags: ['13+'], date: '2026-03-25' },
        ]
    },
    {
        id: 'extensions', title: 'Extensions', icon: '🧩', color: 'purple',
        desc: 'pg_stat_statements, pg_cron, PostGIS, pgBouncer, TimescaleDB',
        articles: [
            { slug: 'pg-stat-statements-guide', title: 'pg_stat_statements Complete Guide', file: 'extensions/pg-stat-statements-guide.md', tags: ['13+'], date: '2026-03-25' },
        ]
    },
    {
        id: 'installation', title: 'Installation', icon: '📥', color: 'blue',
        desc: 'Ubuntu, RHEL/OL, Fedora, Docker, Bare Metal',
        articles: [
            { slug: 'install-postgresql-17-ubuntu-2404', title: 'Install PostgreSQL 17 on Ubuntu 24.04', file: 'installation/install-postgresql-17-ubuntu-2404.md', tags: ['17'], date: '2026-03-25' },
        ]
    },
    {
        id: 'performance', title: 'Performance & Tuning', icon: '🚀', color: 'green',
        desc: 'EXPLAIN ANALYZE, Indexing, VACUUM, Statistics, work_mem',
        articles: [
            { slug: 'explain-analyze-deep-dive', title: 'EXPLAIN ANALYZE Deep Dive', file: 'performance/explain-analyze-deep-dive.md', tags: ['13+'], date: '2026-03-25' },
        ]
    },
    {
        id: 'security', title: 'Security', icon: '🔒', color: 'red',
        desc: 'Roles, pg_hba.conf, SSL, Row-Level Security, Audit Logging',
        articles: [
            { slug: 'row-level-security-postgresql', title: 'Row-Level Security in PostgreSQL', file: 'security/row-level-security-postgresql.md', tags: ['9.5+'], date: '2026-03-25' },
        ]
    },
    {
        id: 'jsonb', title: 'JSON / JSONB', icon: '{ }', color: 'yellow',
        desc: 'JSONB Operators, Indexing, jsonb_path_query, json_agg',
        articles: [
            { slug: 'jsonb-operators-indexing-postgresql-16', title: 'JSONB Operators & Indexing in PostgreSQL 16', file: 'jsonb/jsonb-operators-indexing-postgresql-16.md', tags: ['12','13','14','15','16','17'], date: '2026-03-25' },
        ]
    },
    {
        id: 'scripts', title: 'Scripts Library', icon: '📜', color: 'orange',
        desc: 'DBA Monitoring and Admin Scripts',
        articles: [
            { slug: 'table-bloat-check', title: 'Table Bloat Detection Script', file: 'scripts/table_bloat_check.sql', tags: ['13+'], date: '2026-03-25' },
            { slug: 'index-usage-report', title: 'Index Usage Report Script', file: 'scripts/index_usage_report.sql', tags: ['13+'], date: '2026-03-25' },
        ]
    },
    {
        id: 'linux-docker', title: 'Linux & Docker', icon: '🐧', color: 'blue',
        desc: 'Install PostgreSQL on Linux Distros, Docker Compose Setup',
        articles: []
    },
];

const FEATURED_ARTICLES = [
    { cat: 'jsonb', slug: 'jsonb-operators-indexing-postgresql-16', tag: 'JSON/JSONB', title: 'JSONB Operators & Indexing in PostgreSQL 16', desc: 'Complete guide to JSONB extraction, containment, modification operators and GIN/B-Tree indexing strategies.' },
    { cat: 'sql', slug: 'window-functions-in-postgresql', tag: 'SQL', title: 'Window Functions in PostgreSQL', desc: 'ROW_NUMBER, RANK, LAG/LEAD, running totals, moving averages, and frame clauses with practical examples.' },
    { cat: 'scripts', slug: 'table-bloat-check', tag: 'Scripts', title: 'Table Bloat Detection Script', desc: 'Production-safe SQL script to identify bloated tables, dead rows, and recommend VACUUM or pg_repack.' },
    { cat: 'scripts', slug: 'index-usage-report', tag: 'Scripts', title: 'Index Usage Report', desc: 'Find unused indexes, duplicates, and oversized indexes. Reclaim disk space and improve write performance.' },
];

// ============================
// Header scroll effect
// ============================
const header = document.getElementById('header');
if (header) {
    window.addEventListener('scroll', () => {
        header.classList.toggle('scrolled', window.scrollY > 10);
    });
}

// ============================
// Mobile nav
// ============================
const menuBtn = document.getElementById('menuBtn');
const mobileNav = document.getElementById('mobileNav');
const mobileNavClose = document.getElementById('mobileNavClose');

if (menuBtn && mobileNav) {
    menuBtn.addEventListener('click', () => mobileNav.classList.add('open'));
    mobileNavClose.addEventListener('click', () => mobileNav.classList.remove('open'));
}

// ============================
// Keyboard shortcut: Ctrl+K for search
// ============================
document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        const input = document.getElementById('searchInput');
        if (input) input.focus();
    }
});

// ============================
// Index page: Populate categories
// ============================
const categoryGrid = document.getElementById('categoryGrid');
if (categoryGrid) {
    CATEGORIES.forEach(cat => {
        const articleCount = cat.articles.length;
        const card = document.createElement('a');
        card.href = `category.html?cat=${cat.id}`;
        card.className = 'category-card';
        card.innerHTML = `
            <div class="category-card__icon category-card__icon--${cat.color}">${cat.icon}</div>
            <div class="category-card__title">${cat.title}</div>
            <div class="category-card__desc">${cat.desc}</div>
            <div class="category-card__count">${articleCount} article${articleCount !== 1 ? 's' : ''}</div>
        `;
        categoryGrid.appendChild(card);
    });
}

// ============================
// Index page: Populate featured articles
// ============================
const featuredGrid = document.getElementById('featuredGrid');
if (featuredGrid) {
    FEATURED_ARTICLES.forEach(art => {
        const card = document.createElement('a');
        card.href = `article.html?cat=${art.cat}&slug=${art.slug}`;
        card.className = 'featured-card';
        card.innerHTML = `
            <span class="featured-card__tag">${art.tag}</span>
            <div class="featured-card__title">${art.title}</div>
            <div class="featured-card__desc">${art.desc}</div>
            <div class="featured-card__meta">📄 Full article with examples</div>
        `;
        featuredGrid.appendChild(card);
    });
}

// ============================
// Utility: get URL param
// ============================
function getParam(name) {
    return new URLSearchParams(window.location.search).get(name);
}

// ============================
// Utility: find category/article data
// ============================
function findCategory(catId) {
    return CATEGORIES.find(c => c.id === catId);
}

function findArticle(catId, slug) {
    const cat = findCategory(catId);
    if (!cat) return null;
    return cat.articles.find(a => a.slug === slug);
}
