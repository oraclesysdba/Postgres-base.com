/**
 * PostgreSQL DBA Complete Guide — Main Application (SSG Version)
 */
(function () {
  'use strict';

  const isGuide = window.location.pathname.includes('/guide/');
  const rootPrefix = isGuide ? '../' : './';
  const guidePrefix = isGuide ? '' : 'guide/';

  // ======================
  // Chapter Data
  // ======================
  const SECTIONS = [
    {
      title: 'Getting Started',
      icon: '📘',
      chapters: [
        { num: 1,  title: 'Introduction to PostgreSQL',          url: guidePrefix + 'chapter-01.html', file: guidePrefix + 'Chapter-01-Introduction-to-PostgreSQL.md' },
        { num: 2,  title: 'Database Basics',                     url: guidePrefix + 'chapter-02.html', file: guidePrefix + 'Chapter-02-Database-Basics.md' },
        { num: 3,  title: 'SQL Fundamentals',                    url: guidePrefix + 'chapter-03.html', file: guidePrefix + 'Chapter-03-SQL-Fundamentals.md' },
      ]
    },
    {
      title: 'Architecture & Configuration',
      icon: '🏗️',
      chapters: [
        { num: 6,  title: 'PostgreSQL Architecture',             url: guidePrefix + 'chapter-06.html', file: guidePrefix + 'Chapter-06-PostgreSQL-Architecture.md' },
        { num: 5,  title: 'Configuration Management',            url: guidePrefix + 'chapter-05.html', file: guidePrefix + 'Chapter-05-Configuration-Management.md' },
      ]
    },
    {
      title: 'Performance & Tuning',
      icon: '🚀',
      chapters: [
        { num: 4,  title: 'Performance Tuning Basics',           url: guidePrefix + 'chapter-04.html', file: guidePrefix + 'Chapter-04-Performance-Tuning-Basics.md' },
        { num: 14, title: 'Partitioning',                        url: guidePrefix + 'chapter-14.html', file: guidePrefix + 'Chapter-14-Partitioning.md' },
      ]
    },
    {
      title: 'Administration',
      icon: '🔧',
      chapters: [
        { num: 7,  title: 'Database Maintenance Operations',     url: guidePrefix + 'chapter-07.html', file: guidePrefix + 'Chapter-07-Database-Maintenance-Operations.md' },
        { num: 8,  title: 'User and Role Management',            url: guidePrefix + 'chapter-08.html', file: guidePrefix + 'Chapter-08-User-and-Role-Management.md' },
        { num: 15, title: 'PostgreSQL Administration',           url: guidePrefix + 'chapter-15.html', file: guidePrefix + 'Chapter-15-PostgreSQL-Administration.md' },
      ]
    },
    {
      title: 'Backup, Recovery & HA',
      icon: '🛡️',
      chapters: [
        { num: 9,  title: 'Backup and Recovery',                 url: guidePrefix + 'chapter-09.html', file: guidePrefix + 'Chapter-09-Backup-and-Recovery.md' },
        { num: 10, title: 'Disaster Recovery',                   url: guidePrefix + 'chapter-10.html', file: guidePrefix + 'Chapter-10-Disaster-Recovery.md' },
        { num: 12, title: 'High Availability and Replication',   url: guidePrefix + 'chapter-12.html', file: guidePrefix + 'Chapter-12-High-Availability-and-Replication.md' },
      ]
    },
    {
      title: 'Migration & Cloud',
      icon: '☁️',
      chapters: [
        { num: 13, title: 'Database Upgrade',                    url: guidePrefix + 'chapter-13.html', file: guidePrefix + 'Chapter-13-Database-Upgrade.md' },
        { num: 16, title: 'Migration',                           url: guidePrefix + 'chapter-16.html', file: guidePrefix + 'Chapter-16-Migration.md' },
        { num: 17, title: 'Oracle to PostgreSQL Migration',      url: guidePrefix + 'chapter-17.html', file: guidePrefix + 'Chapter-17-Oracle-to-PostgreSQL-Migration.md' },
        { num: 18, title: 'AWS RDS for PostgreSQL',              url: guidePrefix + 'chapter-18.html', file: guidePrefix + 'Chapter-18-AWS-RDS-for-PostgreSQL.md' },
      ]
    },
    {
      title: 'Extensions & Tools',
      icon: '🧩',
      chapters: [
        { num: 11, title: 'Extensions in PostgreSQL',            url: guidePrefix + 'chapter-11.html', file: guidePrefix + 'Chapter-11-Extensions-in-PostgreSQL.md' },
        { num: 19, title: 'PostgreSQL DBA Tools',                url: guidePrefix + 'chapter-19.html', file: guidePrefix + 'Chapter-19-PostgreSQL-DBA-Tools.md' },
      ]
    },
  ];

  const ALL_CHAPTERS = SECTIONS.flatMap(s => s.chapters);

  const pathMatch = window.location.pathname.match(/chapter-(\d+)\.html$/);
  const currentChapterNum = pathMatch ? parseInt(pathMatch[1], 10) : null;
  const currentChapter = currentChapterNum ? ALL_CHAPTERS.find(c => c.num === currentChapterNum) : null;

  let searchIndex = [];

  // ======================
  // DOM References
  // ======================
  const sidebarEl     = document.getElementById('sidebar');
  const sidebarNavEl  = document.getElementById('sidebarNav');
  const sidebarToggle = document.getElementById('sidebarToggle');
  const sidebarOverlay= document.getElementById('sidebarOverlay');
  const welcomeEl     = document.getElementById('welcomeScreen');
  const welcomeGrid   = document.getElementById('welcomeGrid');
  const articleEl     = document.getElementById('articleView');
  const articleBody   = document.getElementById('articleBody');
  const breadcrumbEl  = document.getElementById('breadcrumb');
  const tocListEl     = document.getElementById('tocList');
  const tocPanelEl    = document.getElementById('tocPanel');
  const searchInput   = document.getElementById('searchInput');
  const searchResults = document.getElementById('searchResults');
  const homeLink      = document.getElementById('homeLink');
  const backToTopBtn  = document.getElementById('backToTop');
  const prevBtn       = document.getElementById('prevChapter');
  const nextBtn       = document.getElementById('nextChapter');
  const prevBtn2      = document.getElementById('prevChapter2');
  const nextBtn2      = document.getElementById('nextChapter2');

  function buildSidebar() {
    let html = '';
    SECTIONS.forEach((section, sIdx) => {
      html += `<div class="sidebar__section">
        <div class="sidebar__section-title" data-section="${sIdx}">
          <span class="sidebar__section-icon">${section.icon}</span>
          ${section.title}
          <span class="sidebar__section-toggle">▼</span>
        </div>
        <ul class="sidebar__links" data-section-list="${sIdx}">`;
      section.chapters.forEach(ch => {
        const isActive = currentChapterNum === ch.num ? 'active' : '';
        html += `<li><a href="${ch.url}" class="sidebar__link ${isActive}" data-chapter="${ch.num}">
          <span class="sidebar__link-num">${String(ch.num).padStart(2, '0')}</span>
          ${ch.title}
        </a></li>`;
      });
      html += `</ul></div>`;
    });
    sidebarNavEl.innerHTML = html;

    document.querySelectorAll('.sidebar__section-title').forEach(title => {
      title.addEventListener('click', () => {
        const idx = title.dataset.section;
        const list = document.querySelector(`[data-section-list="${idx}"]`);
        const toggle = title.querySelector('.sidebar__section-toggle');
        list.classList.toggle('collapsed');
        toggle.classList.toggle('collapsed');
      });
    });

    if (currentChapterNum) {
      const activeLink = document.querySelector(`.sidebar__link[data-chapter="${currentChapterNum}"]`);
      if (activeLink) {
        const section = activeLink.closest('.sidebar__section');
        const list = section.querySelector('.sidebar__links');
        const toggle = section.querySelector('.sidebar__section-toggle');
        if (list.classList.contains('collapsed')) {
          list.classList.remove('collapsed');
          toggle.classList.remove('collapsed');
        }
        setTimeout(() => {
          activeLink.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }, 100);
      }
    }
  }

  function buildWelcome() {
    if (!welcomeGrid) return;
    let html = '';
    SECTIONS.forEach((section, sIdx) => {
      const chList = section.chapters.map(ch =>
        `Ch${ch.num}: ${ch.title}`
      ).join('<br>');
      const firstChapHref = section.chapters[0].url;
      html += `<a href="${firstChapHref}" class="welcome__card" data-section="${sIdx}" style="text-decoration:none; color:inherit;">
        <span class="welcome__card-count">${section.chapters.length} chapters</span>
        <div class="welcome__card-icon">${section.icon}</div>
        <div class="welcome__card-title">${section.title}</div>
        <div class="welcome__card-chapters">${chList}</div>
      </a>`;
    });
    welcomeGrid.innerHTML = html;
  }

  function setupPage() {
    if (currentChapter) {
      if (welcomeEl) welcomeEl.style.display = 'none';
      if (articleEl) articleEl.style.display = 'block';

      const section = SECTIONS.find(s => s.chapters.includes(currentChapter));
      if (breadcrumbEl) {
        breadcrumbEl.innerHTML = `<a href="${rootPrefix}index.html">Home</a><span>›</span><span>${section ? section.title : ''}</span><span>›</span><span>Chapter ${currentChapter.num}</span>`;
      }
      
      updateNavButtons();
      
      if (articleBody) {
        enhanceCodeBlocks();
        wrapTables();
        buildTOC();
      }
    } else {
      if (welcomeEl) welcomeEl.style.display = '';
      if (articleEl) articleEl.style.display = 'none';
      if (tocPanelEl) tocPanelEl.style.display = 'none';
    }
  }

  function enhanceCodeBlocks() {
    articleBody.querySelectorAll('pre').forEach(pre => {
      const code = pre.querySelector('code');
      if (!code) return;
      
      const langClass = Array.from(pre.classList).find(c => c.startsWith('highlight-source-')) || 
                        Array.from(code.classList).find(c => c.startsWith('language-'));
      
      let lang = 'code';
      if (langClass) lang = langClass.replace('language-', '').replace('highlight-source-', '');
      
      const bar = document.createElement('div');
      bar.className = 'code-bar';
      bar.innerHTML = `<span class="code-bar__lang">${lang}</span><button class="code-bar__copy">Copy</button>`;
      bar.querySelector('.code-bar__copy').addEventListener('click', function () {
        navigator.clipboard.writeText(code.textContent).then(() => {
          this.textContent = 'Copied!';
          this.classList.add('copied');
          setTimeout(() => { this.textContent = 'Copy'; this.classList.remove('copied'); }, 2000);
        });
      });
      pre.insertBefore(bar, code);
    });
  }

  function wrapTables() {
    articleBody.querySelectorAll('table').forEach(table => {
      if (table.parentElement.classList.contains('table-wrap')) return;
      const wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });
  }

  function buildTOC() {
    const headings = articleBody.querySelectorAll('h2, h3');
    if (!tocListEl || !tocPanelEl) return;
    tocListEl.innerHTML = '';
    if (headings.length === 0) { tocPanelEl.style.display = 'none'; return; }
    tocPanelEl.style.display = '';

    headings.forEach((h, i) => {
      if (!h.id) {
        h.id = 'h-' + i + '-' + h.textContent.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      }
      const li = document.createElement('li');
      li.className = 'toc__item';
      const a = document.createElement('a');
      a.href = '#' + h.id;
      a.className = 'toc__link' + (h.tagName === 'H3' ? ' toc__link--h3' : '');
      a.textContent = h.textContent;
      a.addEventListener('click', (e) => {
        e.preventDefault();
        h.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      li.appendChild(a);
      tocListEl.appendChild(li);
    });

    setupScrollTracking(headings);
  }

  function setupScrollTracking(headings) {
    const links = tocListEl.querySelectorAll('.toc__link');
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          links.forEach(l => l.classList.remove('active'));
          const active = tocListEl.querySelector(`a[href="#${entry.target.id}"]`);
          if (active) active.classList.add('active');
        }
      });
    }, { rootMargin: '-60px 0px -70% 0px' });
    headings.forEach(h => observer.observe(h));
  }

  function updateNavButtons() {
    const idx = ALL_CHAPTERS.indexOf(currentChapter);
    if (idx === -1) return;
    const hasPrev = idx > 0;
    const hasNext = idx < ALL_CHAPTERS.length - 1;

    [prevBtn, prevBtn2].forEach(b => { 
      if (!b) return;
      b.disabled = !hasPrev; 
      b.onclick = hasPrev ? () => { window.location.href = rootPrefix + ALL_CHAPTERS[idx - 1].url; } : null; 
    });
    [nextBtn, nextBtn2].forEach(b => { 
      if (!b) return;
      b.disabled = !hasNext; 
      b.onclick = hasNext ? () => { window.location.href = rootPrefix + ALL_CHAPTERS[idx + 1].url; } : null; 
    });
  }

  if (sidebarToggle) {
      sidebarToggle.addEventListener('click', () => {
        sidebarEl.classList.toggle('open');
        sidebarOverlay.classList.toggle('active');
      });
  }
  if (sidebarOverlay) {
      sidebarOverlay.addEventListener('click', () => {
        sidebarEl.classList.remove('open');
        sidebarOverlay.classList.remove('active');
      });
  }

  // ======================
  // Search
  // ======================
  function buildSearchIndex() {
    ALL_CHAPTERS.forEach(ch => {
      fetch(rootPrefix + ch.file) 
        .then(r => r.ok ? r.text() : '')
        .then(md => {
          const lines = md.split('\n');
          let currentHeading = '';
          lines.forEach((line, lineIdx) => {
            if (line.startsWith('#')) {
              const level = line.match(/^#+/)[0].length;
              const text = line.replace(/^#+\s*/, '');
              currentHeading = text;
              searchIndex.push({ chapterNum: ch.num, chapterTitle: ch.title, heading: text, level, lineIdx, url: rootPrefix + ch.url, markdown: md });
            }
          });
          // Check if index misses content. We store standard chapter ref
          searchIndex.push({ chapterNum: ch.num, chapterTitle: ch.title, heading: '', level: 0, lineIdx: 0, url: rootPrefix + ch.url, markdown: md });
        })
        .catch(() => {});
    });
  }

  let searchTimeout;
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(doSearch, 200);
    });
    searchInput.addEventListener('focus', () => { if (searchInput.value.trim()) doSearch(); });
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.topbar__search') && searchResults) searchResults.classList.remove('active');
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); if (searchInput) searchInput.focus(); }
    if (e.key === 'Escape' && searchResults) { searchResults.classList.remove('active'); searchInput.blur(); }
  });

  function doSearch() {
    const q = searchInput.value.trim().toLowerCase();
    if (!q || q.length < 2) { searchResults.classList.remove('active'); return; }

    const matches = [];

    searchIndex.forEach(item => {
      if (item.heading && item.heading.toLowerCase().includes(q)) {
        matches.push({ type: 'heading', ...item, contentMatch: '' });
      } else {
         const lines = item.markdown.split('\n');
         for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (!line.startsWith('#') && line.toLowerCase().includes(q) && line.trim().length > 10) {
              matches.push({ type: 'content', chapterNum: item.chapterNum, chapterTitle: item.chapterTitle, heading: item.heading, contentMatch: line.trim(), lineIdx: i, url: item.url });
              if (matches.length > 30) break;
            }
         }
      }
    });

    if (matches.length === 0) {
      searchResults.innerHTML = '<div class="search-no-results">No results found</div>';
      searchResults.classList.add('active');
      return;
    }

    const perChapter = {};
    const filtered = matches.filter(m => {
      const k = m.chapterNum;
      perChapter[k] = (perChapter[k] || 0) + 1;
      return perChapter[k] <= 3;
    }).slice(0, 15);

    searchResults.innerHTML = filtered.map(m => {
      const text = m.type === 'heading' ? m.heading : m.contentMatch.substring(0, 120);
      const highlighted = highlightMatch(text, q);
      return `<a href="${m.url}" class="search-result" style="text-decoration:none; color:inherit; display:block;">
        <div class="search-result__chapter">Chapter ${m.chapterNum}</div>
        <div class="search-result__title">${m.chapterTitle}</div>
        <div class="search-result__match">${highlighted}</div>
      </a>`;
    }).join('');

    searchResults.classList.add('active');
  }

  function highlightMatch(text, query) {
    const idx = text.toLowerCase().indexOf(query);
    if (idx === -1) return escapeHtml(text);
    const before = text.substring(0, idx);
    const match = text.substring(idx, idx + query.length);
    const after = text.substring(idx + query.length);
    return escapeHtml(before) + '<mark>' + escapeHtml(match) + '</mark>' + escapeHtml(after);
  }

  function escapeHtml(str) {
    const p = document.createElement('p');
    p.textContent = str;
    return p.innerHTML;
  }

  window.addEventListener('scroll', () => {
    if (backToTopBtn) backToTopBtn.classList.toggle('visible', window.scrollY > 400);
  });
  if (backToTopBtn) {
    backToTopBtn.addEventListener('click', () => { window.scrollTo({ top: 0, behavior: 'smooth' }); });
  }

  // ======================
  //  Init
  // ======================
  buildSidebar();
  buildWelcome();
  setupPage();

  setTimeout(buildSearchIndex, 500);
})();
