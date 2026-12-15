(() => {
  const mount = document.getElementById('video-theater');
  if (!mount || !window.CHESS_VIDEOS) return;

  const collectionKey = mount.dataset.collection;
  const collection = window.CHESS_VIDEOS[collectionKey];
  if (!collection || !collection.items.length) return;

  const videoEl = document.getElementById('theater-video');
  const titleEl = document.getElementById('theater-title');
  const tagEl = document.getElementById('theater-tag');
  const descEl = document.getElementById('theater-desc');
  const countEl = document.getElementById('theater-count');
  const playlistEl = document.getElementById('theater-playlist');
  const searchInput = document.getElementById('playlist-search');
  const prevBtn = document.getElementById('btn-prev-video');
  const nextBtn = document.getElementById('btn-next-video');
  const autoplayToggle = document.getElementById('toggle-autoplay');

  let currentIndex = 0;
  let searchQuery = '';
  let autoPlayNext = true;

  const params = new URLSearchParams(window.location.search);
  const requested = parseInt(params.get('v'), 10);
  if (!Number.isNaN(requested) && requested >= 0 && requested < collection.items.length) {
    currentIndex = requested;
  }

  function formatIndex(idx) {
    return String(idx + 1).padStart(2, '0');
  }

  function loadVideo(idx, shouldPlay = false) {
    if (idx < 0 || idx >= collection.items.length) return;
    currentIndex = idx;
    const item = collection.items[idx];
    const encodedSrc = `/assets/videos/${encodeURIComponent(item.file)}`;

    if (videoEl.getAttribute('src') !== encodedSrc) {
      videoEl.setAttribute('src', encodedSrc);
      videoEl.load();
    }

    titleEl.textContent = item.title;
    tagEl.textContent = item.tag;
    descEl.textContent = item.description;
    countEl.textContent = `${idx + 1} / ${collection.items.length}`;

    if (shouldPlay) {
      videoEl.play().catch(() => {});
    }

    const url = new URL(window.location.href);
    url.searchParams.set('v', String(idx));
    window.history.replaceState({}, '', url);

    renderPlaylist();
  }

  function renderPlaylist() {
    const query = searchQuery.trim().toLowerCase();
    const filtered = collection.items
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        if (!query) return true;
        return (
          item.title.toLowerCase().includes(query) ||
          item.tag.toLowerCase().includes(query) ||
          item.description.toLowerCase().includes(query)
        );
      });

    if (!filtered.length) {
      playlistEl.innerHTML = `<div class="playlist-empty">No lessons match "${searchQuery.replace(/[<>&"]/g, '')}".</div>`;
      return;
    }

    playlistEl.innerHTML = filtered
      .map(({ item, idx }) => {
        const isActive = idx === currentIndex;
        return `
          <button type="button" class="playlist-item${isActive ? ' is-active' : ''}" data-index="${idx}" aria-current="${isActive ? 'true' : 'false'}">
            <span class="playlist-num mono">${formatIndex(idx)}</span>
            <span class="playlist-meta">
              <span class="playlist-title">${item.title}</span>
              <span class="playlist-tag mono">${item.tag}</span>
            </span>
            <span class="playlist-state" aria-hidden="true">
              <i class="fa-solid ${isActive ? 'fa-volume-high' : 'fa-play'}"></i>
            </span>
          </button>
        `;
      })
      .join('');
  }

  playlistEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.playlist-item');
    if (!btn) return;
    const idx = parseInt(btn.dataset.index, 10);
    if (!Number.isNaN(idx)) {
      loadVideo(idx, true);
    }
  });

  searchInput?.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    renderPlaylist();
  });

  prevBtn?.addEventListener('click', () => {
    const prevIdx = (currentIndex - 1 + collection.items.length) % collection.items.length;
    loadVideo(prevIdx, true);
  });

  nextBtn?.addEventListener('click', () => {
    const nextIdx = (currentIndex + 1) % collection.items.length;
    loadVideo(nextIdx, true);
  });

  autoplayToggle?.addEventListener('change', (e) => {
    autoPlayNext = e.target.checked;
  });

  videoEl.addEventListener('ended', () => {
    if (!autoPlayNext) return;
    const nextIdx = (currentIndex + 1) % collection.items.length;
    loadVideo(nextIdx, true);
  });

  loadVideo(currentIndex, false);
})();
