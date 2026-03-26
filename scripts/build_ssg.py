import os
import json
import urllib.request
import re

ROOT_DIR = r"c:\Users\samson.j\Documents\postdoc\postgres-base"
GUIDE_DIR = os.path.join(ROOT_DIR, "guide")

BASE_URL = "https://your-domain.com" # Update this when actual domain is known

CHAPTERS = [
    {"num": 1,  "file": "Chapter-01-Introduction-to-PostgreSQL.md"},
    {"num": 2,  "file": "Chapter-02-Database-Basics.md"},
    {"num": 3,  "file": "Chapter-03-SQL-Fundamentals.md"},
    {"num": 4,  "file": "Chapter-04-Performance-Tuning-Basics.md"},
    {"num": 5,  "file": "Chapter-05-Configuration-Management.md"},
    {"num": 6,  "file": "Chapter-06-PostgreSQL-Architecture.md"},
    {"num": 7,  "file": "Chapter-07-Database-Maintenance-Operations.md"},
    {"num": 8,  "file": "Chapter-08-User-and-Role-Management.md"},
    {"num": 9,  "file": "Chapter-09-Backup-and-Recovery.md"},
    {"num": 10, "file": "Chapter-10-Disaster-Recovery.md"},
    {"num": 11, "file": "Chapter-11-Extensions-in-PostgreSQL.md"},
    {"num": 12, "file": "Chapter-12-High-Availability-and-Replication.md"},
    {"num": 13, "file": "Chapter-13-Database-Upgrade.md"},
    {"num": 14, "file": "Chapter-14-Partitioning.md"},
    {"num": 15, "file": "Chapter-15-PostgreSQL-Administration.md"},
    {"num": 16, "file": "Chapter-16-Migration.md"},
    {"num": 17, "file": "Chapter-17-Oracle-to-PostgreSQL-Migration.md"},
    {"num": 18, "file": "Chapter-18-AWS-RDS-for-PostgreSQL.md"},
    {"num": 19, "file": "Chapter-19-PostgreSQL-DBA-Tools.md"}
]

def strip_markdown(text):
    """Strip markdown syntax for plain-text meta description."""
    text = re.sub(r'\*{1,3}(.*?)\*{1,3}', r'\1', text)
    text = re.sub(r'`(.*?)`', r'\1', text)
    text = re.sub(r'\[(.*?)\]\(.*?\)', r'\1', text)
    text = re.sub(r'^#+\s*', '', text)
    return text.strip()

def make_seo_head_extras(title, desc, canonical_url, chapter_num):
    """Build canonical, OG, Twitter, and JSON-LD tags."""
    # Escape quotes in JSON-LD values
    jsonld = json.dumps({
        "@context": "https://schema.org",
        "@type": "TechArticle",
        "headline": title,
        "description": desc,
        "url": canonical_url,
        "datePublished": "2024-01-01",
        "author": {"@type": "Person", "name": "Samson J"},
        "publisher": {
            "@type": "Organization",
            "name": "PostgreSQL DBA Guide"
        }
    }, indent=2)
    return (
        f'    <link rel="canonical" href="{canonical_url}">\n'
        f'    <link rel="preconnect" href="https://fonts.googleapis.com">\n'
        f'    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
        f'    <meta property="og:type" content="article">\n'
        f'    <meta property="og:title" content="{title}">\n'
        f'    <meta property="og:description" content="{desc}">\n'
        f'    <meta property="og:url" content="{canonical_url}">\n'
        f'    <meta name="twitter:card" content="summary">\n'
        f'    <meta name="twitter:title" content="{title}">\n'
        f'    <meta name="twitter:description" content="{desc}">\n'
        f'    <script type="application/ld+json">{jsonld}</script>\n'
    )

# Read base template
with open(os.path.join(ROOT_DIR, "index.html"), "r", encoding="utf-8") as f:
    template = f.read()

# Remove marked.js from base template (no longer needed)
template = template.replace(
    '<script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js" defer></script>', ''
)
with open(os.path.join(ROOT_DIR, "index.html"), "w", encoding="utf-8") as f:
    f.write(template)
print("index.html cleaned.")

# Build sub-page template (for guide/ directory)
template_sub = template
template_sub = template_sub.replace('href="css/', 'href="../css/')
template_sub = template_sub.replace('src="js/', 'src="../js/')
# Fix home link
template_sub = template_sub.replace(
    'id="homeLink" href="#"', 'id="homeLink" href="../index.html"'
)
template_sub = template_sub.replace(
    'href="#" class="topbar__brand" id="homeLink"',
    'href="../index.html" class="topbar__brand" id="homeLink"'
)
# Show article, hide welcome by default in chapter pages
template_sub = template_sub.replace(
    '<div class="welcome" id="welcomeScreen">',
    '<div class="welcome" id="welcomeScreen" style="display:none">'
)
template_sub = template_sub.replace(
    '<article class="article" id="articleView" style="display:none">',
    '<article class="article" id="articleView">'
)

sitemap_urls = [BASE_URL + "/"]

for ch in CHAPTERS:
    num_str = str(ch['num']).zfill(2)
    md_path = os.path.join(GUIDE_DIR, ch['file'])
    out_html = f"chapter-{num_str}.html"
    out_path = os.path.join(GUIDE_DIR, out_html)

    print(f"Processing Ch{num_str}…", end=" ", flush=True)

    with open(md_path, "r", encoding="utf-8") as f:
        md_text = f.read()

    # --- SEO Title ---
    title_match = re.search(r'^#\s+(.+)$', md_text, re.MULTILINE)
    raw_title = title_match.group(1).strip() if title_match else f"Chapter {ch['num']}"
    # Remove "Chapter N: " if already present in the H1 text
    clean_title = re.sub(r'^Chapter\s+\d+[:\-\u2014]\s*', '', raw_title, flags=re.IGNORECASE).strip()
    page_title_name = clean_title if clean_title else raw_title
    seo_title = f"Chapter {num_str}: {page_title_name} | PostgreSQL DBA Guide"

    # --- SEO Description (first substantial paragraph, markdown stripped) ---
    seo_desc = f"PostgreSQL DBA Guide Chapter {ch['num']}: {page_title_name} — a comprehensive reference for DBAs."
    for line in md_text.split('\n'):
        line = line.strip()
        if line.startswith(('#', '>', '-', '*', '|', '[', '!')):
            continue
        cleaned = strip_markdown(line)
        if len(cleaned) > 60 and 'Author' not in cleaned:
            seo_desc = cleaned[:155] + ('...' if len(cleaned) > 155 else '')
            break

    # --- Render Markdown via GitHub API ---
    payload = json.dumps({"text": md_text}).encode('utf-8')
    req = urllib.request.Request('https://api.github.com/markdown', data=payload)
    req.add_header('Content-Type', 'application/json')
    try:
        rendered_html = urllib.request.urlopen(req, timeout=30).read().decode('utf-8')
    except Exception as e:
        print(f"ERROR: {e}")
        continue

    # --- Build HTML Page ---
    page_html = template_sub

    page_html = page_html.replace(
        "<title>PostgreSQL DBA Complete Guide</title>",
        f"<title>{seo_title}</title>"
    )
    page_html = page_html.replace(
        'content="Comprehensive PostgreSQL DBA reference — 19 chapters covering fundamentals, architecture, performance, backup, replication, migration, and more."',
        f'content="{seo_desc}"'
    )

    canonical_url = f"{BASE_URL}/guide/{out_html}"
    head_extras = make_seo_head_extras(seo_title, seo_desc, canonical_url, ch['num'])
    page_html = page_html.replace('</head>', head_extras + '</head>')
    page_html = page_html.replace('<div class="spinner"></div>', rendered_html)

    with open(out_path, "w", encoding="utf-8") as f:
        f.write(page_html)

    sitemap_urls.append(canonical_url)
    print(f"OK → {out_html}")

# --- sitemap.xml ---
sitemap_xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
for url in sitemap_urls:
    sitemap_xml += f'  <url>\n    <loc>{url}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>\n'
sitemap_xml += '</urlset>'
with open(os.path.join(ROOT_DIR, "sitemap.xml"), "w", encoding="utf-8") as f:
    f.write(sitemap_xml)

# --- robots.txt ---
with open(os.path.join(ROOT_DIR, "robots.txt"), "w", encoding="utf-8") as f:
    f.write(f"User-agent: *\nAllow: /\nSitemap: {BASE_URL}/sitemap.xml\n")

print(f"\nBuild complete — {len(CHAPTERS)} chapters, sitemap.xml, robots.txt.")
