/**
 * postgres-base — Article Page Logic
 * Loads markdown files, renders with marked.js, builds TOC, adds copy buttons
 */

(function () {
    const catId = getParam('cat');
    const slug = getParam('slug');

    if (!catId || !slug) {
        document.getElementById('articleContent').innerHTML =
            '<p>Article not found. <a href="index.html">Return home</a>.</p>';
        return;
    }

    const cat = findCategory(catId);
    const article = findArticle(catId, slug);

    if (!cat || !article) {
        document.getElementById('articleContent').innerHTML =
            '<p>Article not found. <a href="index.html">Return home</a>.</p>';
        return;
    }

    // Set page title
    document.title = `${article.title} — postgres-base`;

    // Set breadcrumb
    const breadcrumbCategory = document.getElementById('breadcrumbCategory');
    breadcrumbCategory.textContent = cat.title;
    breadcrumbCategory.href = `category.html?cat=${cat.id}`;
    document.getElementById('breadcrumbTitle').textContent = article.title;

    // Set version tags
    const versionsEl = document.getElementById('articleVersions');
    if (article.tags && article.tags.length) {
        versionsEl.innerHTML = article.tags.map(t =>
            `<span class="article__version-tag">PostgreSQL ${t}</span>`
        ).join('');
    }

    // Highlight active nav link
    document.querySelectorAll('.header__link').forEach(link => {
        if (link.href.includes(`cat=${catId}`)) {
            link.classList.add('active');
        } else {
            link.classList.remove('active');
        }
    });

    // Load the article markdown
    fetch(article.file)
        .then(res => {
            if (!res.ok) throw new Error('Article not found');
            return res.text();
        })
        .then(md => {
            renderArticle(md);
        })
        .catch(err => {
            document.getElementById('articleContent').innerHTML =
                `<p>Could not load article: ${err.message}. <a href="index.html">Return home</a>.</p>`;
        });

    function renderArticle(md) {
        const contentEl = document.getElementById('articleContent');

        // Configure marked
        if (typeof marked !== 'undefined') {
            marked.setOptions({
                breaks: false,
                gfm: true,
                headerIds: true,
            });
            contentEl.innerHTML = marked.parse(md);
        } else {
            // Fallback: basic markdown rendering
            contentEl.innerHTML = basicMarkdown(md);
        }

        // Enhance code blocks with headers and copy buttons
        enhanceCodeBlocks(contentEl);

        // Build TOC from headings
        buildTOC(contentEl);

        // Set up TOC scroll tracking
        setupScrollTracking();
    }

    function enhanceCodeBlocks(container) {
        const pres = container.querySelectorAll('pre');
        pres.forEach(pre => {
            const code = pre.querySelector('code');
            if (!code) return;

            // Detect language from class
            const langClass = Array.from(code.classList).find(c => c.startsWith('language-'));
            const lang = langClass ? langClass.replace('language-', '') : '';

            // Create header
            const header = document.createElement('div');
            header.className = 'code-header';
            header.innerHTML = `
                <span class="code-header__lang">${lang || 'code'}</span>
                <button class="code-header__copy" onclick="copyCode(this)">Copy</button>
            `;
            pre.insertBefore(header, code);
        });
    }

    function buildTOC(container) {
        const tocList = document.getElementById('tocList');
        if (!tocList) return;

        const headings = container.querySelectorAll('h2, h3');
        if (headings.length === 0) {
            document.getElementById('tocSidebar').style.display = 'none';
            return;
        }

        tocList.innerHTML = '';
        headings.forEach((h, i) => {
            // Ensure heading has an ID
            if (!h.id) {
                h.id = 'heading-' + i + '-' + h.textContent.toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
            }

            const li = document.createElement('li');
            li.className = 'toc__item';
            const a = document.createElement('a');
            a.href = '#' + h.id;
            a.className = 'toc__link' + (h.tagName === 'H3' ? ' toc__link--h3' : '');
            a.textContent = h.textContent;
            li.appendChild(a);
            tocList.appendChild(li);
        });
    }

    function setupScrollTracking() {
        const headings = document.querySelectorAll('.article__content h2, .article__content h3');
        const tocLinks = document.querySelectorAll('.toc__link');

        if (headings.length === 0 || tocLinks.length === 0) return;

        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    tocLinks.forEach(l => l.classList.remove('active'));
                    const activeLink = document.querySelector(`.toc__link[href="#${entry.target.id}"]`);
                    if (activeLink) activeLink.classList.add('active');
                }
            });
        }, { rootMargin: '-80px 0px -70% 0px' });

        headings.forEach(h => observer.observe(h));
    }

    // Basic fallback markdown renderer (if marked.js fails to load)
    function basicMarkdown(md) {
        return md
            .replace(/^### (.+)$/gm, '<h3>$1</h3>')
            .replace(/^## (.+)$/gm, '<h2>$1</h2>')
            .replace(/^# (.+)$/gm, '<h1>$1</h1>')
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/```(\w*)\n([\s\S]*?)```/g, '<pre><code class="language-$1">$2</code></pre>')
            .replace(/^> (.+)$/gm, '<blockquote><p>$1</p></blockquote>')
            .replace(/^- (.+)$/gm, '<li>$1</li>')
            .replace(/\n\n/g, '</p><p>')
            .replace(/^/, '<p>').replace(/$/, '</p>');
    }
})();

// Global copy function for code blocks
function copyCode(btn) {
    const pre = btn.closest('pre');
    const code = pre.querySelector('code');
    const text = code.textContent;

    navigator.clipboard.writeText(text).then(() => {
        btn.textContent = 'Copied!';
        btn.classList.add('copied');
        setTimeout(() => {
            btn.textContent = 'Copy';
            btn.classList.remove('copied');
        }, 2000);
    }).catch(() => {
        // Fallback
        const textarea = document.createElement('textarea');
        textarea.value = text;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        btn.textContent = 'Copied!';
        btn.classList.add('copied');
        setTimeout(() => {
            btn.textContent = 'Copy';
            btn.classList.remove('copied');
        }, 2000);
    });
}
