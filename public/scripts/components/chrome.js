(() => {
  const NAV_ITEMS = [
    { key: 'home', label: 'Home', href: '/index.html', icon: 'fa-house' },
    { key: 'play-ai', label: 'Play AI', href: '/games/chess-ai/index.html', icon: 'fa-robot' },
    { key: 'play-local', label: 'Pass & Play', href: '/games/dom-chess/chess.html', icon: 'fa-chess-board' },
    { key: 'openings', label: 'Openings', href: '/pages/openings/index.html', icon: 'fa-book-open' },
    { key: 'tournaments', label: 'Tournaments', href: '/pages/tournaments.html', icon: 'fa-trophy' },
    { key: 'players', label: 'Grandmasters', href: '/pages/players/magnus.html', icon: 'fa-crown' },
    { key: 'profile', label: 'Profile', href: '/pages/profile.html', icon: 'fa-user' },
  ];

  function renderNavLinks(activeKey, withIcons) {
    return NAV_ITEMS.map((item) => {
      const current = item.key === activeKey ? ' aria-current="page"' : '';
      const iconHtml = withIcons ? `<i class="fa-solid ${item.icon}" aria-hidden="true"></i>` : '';
      return `<li><a href="${item.href}"${current}>${iconHtml}<span>${item.label}</span></a></li>`;
    }).join('');
  }

  function mountHeader() {
    const mount = document.getElementById('site-header');
    if (!mount) return;

    const activeKey = mount.dataset.active || '';
    const hasDarkHero = mount.dataset.heroDark === 'true';

    mount.innerHTML = `
      <a class="skip-link" href="#main-content">Skip to main content</a>
      <header class="site-header${hasDarkHero ? ' is-over-dark' : ''}" id="main-header">
        <div class="site-container header-inner">
          <a href="/index.html" class="brand-link" aria-label="Chess Hub Home">
            <img src="/assets/icons/logo.png" alt="" width="30" height="30">
            <span>Chess <em>Hub</em></span>
          </a>
          <nav class="desktop-nav" aria-label="Primary navigation">
            <ul>${renderNavLinks(activeKey, false)}</ul>
          </nav>
          <button type="button" class="nav-toggle" id="nav-toggle-btn" aria-label="Open navigation menu" aria-expanded="false" aria-controls="mobile-nav-drawer">
            <i class="fa-solid fa-bars" aria-hidden="true"></i>
          </button>
        </div>
      </header>
      <div class="mobile-drawer-backdrop" id="mobile-drawer-backdrop" hidden></div>
      <aside class="mobile-drawer" id="mobile-nav-drawer" aria-label="Mobile navigation" aria-hidden="true">
        <div class="mobile-drawer-head">
          <span class="brand-link">
            <img src="/assets/icons/logo.png" alt="" width="26" height="26">
            <span>Chess <em>Hub</em></span>
          </span>
          <button type="button" class="nav-toggle" id="nav-close-btn" aria-label="Close navigation menu">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
        <nav aria-label="Mobile primary navigation">
          <ul>${renderNavLinks(activeKey, true)}</ul>
        </nav>
        <div style="margin-top:auto;padding-top:1rem;border-top:1px solid var(--border-hairline);">
          <a href="/pages/rate.html" class="btn btn-primary" style="width:100%;">
            <i class="fa-solid fa-star" aria-hidden="true"></i> Rate This Project
          </a>
        </div>
      </aside>
    `;

    const headerEl = document.getElementById('main-header');
    const toggleBtn = document.getElementById('nav-toggle-btn');
    const closeBtn = document.getElementById('nav-close-btn');
    const drawer = document.getElementById('mobile-nav-drawer');
    const backdrop = document.getElementById('mobile-drawer-backdrop');

    const updateScroll = () => {
      if (!headerEl) return;
      headerEl.classList.toggle('is-scrolled', window.scrollY > 8);
      if (hasDarkHero) {
        const heroEl = document.getElementById('top');
        const threshold = heroEl ? Math.max(200, heroEl.offsetHeight - 72) : 520;
        headerEl.classList.toggle('is-over-dark', window.scrollY < threshold);
      }
    };
    window.addEventListener('scroll', updateScroll, { passive: true });
    updateScroll();

    function openDrawer() {
      backdrop.hidden = false;
      requestAnimationFrame(() => {
        backdrop.classList.add('is-open');
        drawer.classList.add('is-open');
      });
      drawer.setAttribute('aria-hidden', 'false');
      toggleBtn.setAttribute('aria-expanded', 'true');
      document.body.style.overflow = 'hidden';
      closeBtn.focus();
    }

    function closeDrawer() {
      backdrop.classList.remove('is-open');
      drawer.classList.remove('is-open');
      drawer.setAttribute('aria-hidden', 'true');
      toggleBtn.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
      setTimeout(() => {
        if (!drawer.classList.contains('is-open')) {
          backdrop.hidden = true;
        }
      }, 220);
      toggleBtn.focus();
    }

    toggleBtn?.addEventListener('click', openDrawer);
    closeBtn?.addEventListener('click', closeDrawer);
    backdrop?.addEventListener('click', closeDrawer);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawer.classList.contains('is-open')) {
        closeDrawer();
      }
    });
  }

  function mountFooter() {
    const mount = document.getElementById('site-footer');
    if (!mount) return;

    mount.innerHTML = `
      <footer class="site-footer" role="contentinfo">
        <div class="site-container">
          <div class="footer-grid">
            <div class="footer-brand">
              <a href="/index.html" class="brand-link">
                <img src="/assets/icons/logo.png" alt="" width="26" height="26">
                <span>Chess <em>Hub</em></span>
              </a>
              <p>Play against Stockfish 19, challenge friends locally, study classic openings, and explore grandmaster history.</p>
            </div>
            <div class="footer-links">
              <a href="/games/chess-ai/index.html">Play AI</a>
              <a href="/games/dom-chess/chess.html">Pass &amp; Play</a>
              <a href="/pages/openings/index.html">Openings</a>
              <a href="/pages/tournaments.html">Tournaments</a>
              <a href="/pages/players/magnus.html">Grandmasters</a>
              <a href="/pages/rate.html">Rate Project</a>
            </div>
          </div>
          <div class="footer-bottom">
            <span>11th Grade Chess Project · Hosted on Firebase</span>
            <span>Built by <a href="https://www.facebook.com/lebron.catubao" target="_blank" rel="noopener noreferrer">Lebron G. Catubao</a></span>
          </div>
        </div>
      </footer>
    `;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      mountHeader();
      mountFooter();
    });
  } else {
    mountHeader();
    mountFooter();
  }
})();
