/**
 * postgres-base — Category Page Logic
 * Lists all articles within a selected category
 */

(function () {
    const catId = getParam('cat');

    if (!catId) {
        window.location.href = 'index.html';
        return;
    }

    const cat = findCategory(catId);
    if (!cat) {
        document.getElementById('categoryTitle').textContent = 'Category Not Found';
        document.getElementById('categoryDesc').textContent = 'No category matches this URL.';
        return;
    }

    // Set page metadata
    document.title = `${cat.title} — postgres-base`;
    document.getElementById('categoryName').textContent = cat.title;
    document.getElementById('categoryTitle').textContent = cat.icon + ' ' + cat.title;
    document.getElementById('categoryDesc').textContent = cat.desc;

    // Highlight active nav link
    document.querySelectorAll('.header__link').forEach(link => {
        if (link.href.includes(`cat=${catId}`)) {
            link.classList.add('active');
        }
    });

    // Populate article list
    const listEl = document.getElementById('articleList');

    if (cat.articles.length === 0) {
        listEl.innerHTML = `
            <div style="text-align:center; padding:3rem; color:var(--text-muted);">
                <p style="font-size:2rem; margin-bottom:1rem;">📝</p>
                <p>No articles in this category yet. Check back soon!</p>
            </div>
        `;
        return;
    }

    cat.articles.forEach(article => {
        const item = document.createElement('a');
        item.href = `article.html?cat=${cat.id}&slug=${article.slug}`;
        item.className = 'article-item';
        item.innerHTML = `
            <div class="article-item__icon">📄</div>
            <div class="article-item__content">
                <div class="article-item__title">${article.title}</div>
                <div class="article-item__meta">
                    <span>${article.tags.join(' · ')}</span>
                    <span>${article.date}</span>
                </div>
            </div>
            <div class="article-item__arrow">→</div>
        `;
        listEl.appendChild(item);
    });
})();
