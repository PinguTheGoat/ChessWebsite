(() => {
  const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

  const AudioFX = {
    ctx: null,
    init() {
      if (!this.ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) this.ctx = new Ctx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    },
    tone(freqStart, freqEnd, dur, type = 'triangle', gainVal = 0.18) {
      this.init();
      if (!this.ctx) return;
      try {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freqStart, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(freqEnd, this.ctx.currentTime + dur);
        gain.gain.setValueAtTime(gainVal, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + dur);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + dur);
      } catch (e) {}
    },
    move() {
      this.tone(300, 140, 0.07, 'triangle', 0.16);
    },
    capture() {
      this.tone(190, 65, 0.11, 'sawtooth', 0.22);
    },
    mate() {
      this.init();
      if (!this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        [523.25, 659.25, 783.99].forEach((freq, idx) => {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.frequency.setValueAtTime(freq, now + idx * 0.11);
          gain.gain.setValueAtTime(0.18, now + idx * 0.11);
          gain.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.11 + 0.18);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now + idx * 0.11);
          osc.stop(now + idx * 0.11 + 0.18);
        });
      } catch (e) {}
    },
  };

  /* =========================================================
     Interactive Showcase Board (Morphy Mate-in-2 + Openings)
     ========================================================= */
  function initShowcaseBoard() {
    const boardEl = document.getElementById('showcase-board');
    if (!boardEl || typeof window.Chess === 'undefined') return;

    const statusEl = document.getElementById('showcase-status');
    const titleEl = document.getElementById('showcase-title');
    const noteEl = document.getElementById('showcase-note');
    const movesEl = document.getElementById('showcase-moves');
    const ctaEl = document.getElementById('showcase-cta');

    const btnHint = document.getElementById('showcase-hint');
    const btnPrev = document.getElementById('showcase-prev');
    const btnAuto = document.getElementById('showcase-auto');
    const btnNext = document.getElementById('showcase-next');
    const btnReset = document.getElementById('showcase-reset');
    const tabs = document.querySelectorAll('[data-showcase-tab]');

    const MODES = {
      puzzle: {
        type: 'puzzle',
        title: "Morphy's Opera Sacrifice (Paris, 1858)",
        fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16',
        steps: [
          {
            from: 'b3',
            to: 'b8',
            replyFrom: 'd7',
            replyTo: 'b8',
            notation: '16. Qb8+!! Nxb8',
            prompt: 'White to move — find the forcing Queen sacrifice to deflect the d7 knight.',
            afterNote: 'Brilliant! 16. Qb8+!! forces 16... Nxb8. Now deliver checkmate in 1 move.',
          },
          {
            from: 'd1',
            to: 'd8',
            notation: '17. Rd8#',
            prompt: 'Now finish the attack — deliver checkmate on the back rank!',
            afterNote: 'Checkmate! 17. Rd8# — one of the most famous combinations in chess history.',
          },
        ],
        ctaLabel: 'Play Stockfish 19',
        ctaHref: '/games/chess-ai/index.html',
      },
      najdorf: {
        type: 'opening',
        title: 'Sicilian Defense · Najdorf (1. e4 c5)',
        line: [
          { san: 'e4', note: 'White claims the center and opens lines for the queen and king’s bishop.' },
          { san: 'c5', note: 'Black fights asymmetrically for d4—the sharpest response to 1. e4.' },
          { san: 'Nf3', note: 'White develops the knight and prepares the central break d4.' },
          { san: 'd6', note: 'Black controls e5 and keeps the pawn structure flexible.' },
          { san: 'd4', note: 'White challenges the center immediately.' },
          { san: 'cxd4', note: 'Black trades a flank pawn for a central pawn—gaining a half-open c-file.' },
          { san: 'Nxd4', note: 'White recaptures centrally with tempo.' },
          { san: 'Nf6', note: 'Black develops while attacking e4.' },
          { san: 'Nc3', note: 'White defends e4 and controls d5.' },
          { san: 'a6', note: 'The Najdorf! Prevents Bb5 checks and prepares ...e5 or ...b5 expansion.' },
        ],
        ctaLabel: 'Study 1. e4 Theater',
        ctaHref: '/pages/openings/e4.html',
      },
      qgd: {
        type: 'opening',
        title: "Queen's Gambit Declined (1. d4 d5 2. c4)",
        line: [
          { san: 'd4', note: 'White stakes out central space with immediate queen protection.' },
          { san: 'd5', note: 'Black mirrors the central claim, preventing e4.' },
          { san: 'c4', note: 'The Queen’s Gambit—attacking d5 from the flank to lure it away from the center.' },
          { san: 'e6', note: 'Black declines the gambit, reinforcing d5 solidly.' },
          { san: 'Nc3', note: 'Increases pressure against d5 and prepares e4.' },
          { san: 'Nf6', note: 'Develops toward the center and guards d5.' },
          { san: 'Bg5', note: 'Pins the f6 knight to the queen, indirectly pressuring d5.' },
          { san: 'Be7', note: 'Unpins calmly and prepares kingside castling.' },
          { san: 'e3', note: 'Solidifies d4 and opens the diagonal for the f1 bishop.' },
          { san: 'O-O', note: 'Black tucks the king away safely—classical positional equilibrium.' },
        ],
        ctaLabel: 'Study 1. d4 Theater',
        ctaHref: '/pages/openings/d4.html',
      },
    };

    let activeKey = 'puzzle';
    let game = new window.Chess();
    let selectedSq = null;
    let lastMove = null;
    let hintSq = null;
    let puzzleStage = 0;
    let puzzleSolved = false;
    let isLocked = false;
    let openingStep = 0;
    let autoTimer = null;

    function stopAuto() {
      if (autoTimer) {
        clearInterval(autoTimer);
        autoTimer = null;
      }
      if (btnAuto) {
        btnAuto.innerHTML = '<i class="fa-solid fa-play" aria-hidden="true"></i> Auto';
      }
    }

    function loadMode(key) {
      stopAuto();
      activeKey = key;
      const mode = MODES[key];
      selectedSq = null;
      lastMove = null;
      hintSq = null;
      isLocked = false;

      tabs.forEach((tab) => {
        const isCurrent = tab.dataset.showcaseTab === key;
        tab.classList.toggle('is-active', isCurrent);
        tab.setAttribute('aria-selected', String(isCurrent));
      });

      titleEl.textContent = mode.title;
      ctaEl.href = mode.ctaHref;
      ctaEl.innerHTML = `${mode.ctaLabel} <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>`;

      if (mode.type === 'puzzle') {
        game = new window.Chess(mode.fen);
        puzzleStage = 0;
        puzzleSolved = false;
        statusEl.textContent = 'White to Mate in 2';
        statusEl.className = 'showcase-status mono';
        noteEl.textContent = mode.steps[0].prompt;
        movesEl.textContent = '15... Qe6 · Your turn (16. ?)';
        btnHint.hidden = false;
        btnPrev.hidden = true;
        btnAuto.hidden = true;
        btnNext.hidden = true;
      } else {
        game = new window.Chess();
        openingStep = 0;
        statusEl.textContent = 'Opening Explorer';
        statusEl.className = 'showcase-status mono';
        noteEl.textContent = 'Step through the opening move by move using Next or Auto.';
        movesEl.textContent = 'Starting position';
        btnHint.hidden = true;
        btnPrev.hidden = false;
        btnAuto.hidden = false;
        btnNext.hidden = false;
      }

      renderBoard();
    }

    function renderBoard() {
      const mode = MODES[activeKey];
      const legalTargets = new Set();
      if (mode.type === 'puzzle' && !puzzleSolved && selectedSq) {
        game.moves({ square: selectedSq, verbose: true }).forEach((m) => legalTargets.add(m.to));
      }

      const cells = [];
      for (let rIdx = 0; rIdx < 8; rIdx++) {
        for (let cIdx = 0; cIdx < 8; cIdx++) {
          const sq = FILES[cIdx] + RANKS[rIdx];
          const isLight = (rIdx + cIdx) % 2 === 0;
          const piece = game.get(sq);

          const classes = ['sc-square', isLight ? 'sc-light' : 'sc-dark'];
          if (lastMove && (lastMove.from === sq || lastMove.to === sq)) classes.push('sc-last');
          if (selectedSq === sq) classes.push('sc-selected');
          if (hintSq && (hintSq.from === sq || hintSq.to === sq)) classes.push('sc-hint');
          if (legalTargets.has(sq)) classes.push('sc-legal');

          const rankAttr = cIdx === 0 ? ` data-rank="${RANKS[rIdx]}"` : '';
          const fileAttr = rIdx === 7 ? ` data-file="${FILES[cIdx]}"` : '';

          let pieceHtml = '';
          if (piece) {
            const code = piece.color + piece.type.toUpperCase();
            pieceHtml = `<img src="/games/chess-ai/img/chesspieces/wikipedia/${code}.png" alt="${piece.color === 'w' ? 'White' : 'Black'} ${piece.type}" draggable="false">`;
          }

          cells.push(`<button type="button" class="${classes.join(' ')}" data-sq="${sq}"${rankAttr}${fileAttr} aria-label="Square ${sq}">${pieceHtml}</button>`);
        }
      }
      boardEl.innerHTML = cells.join('');
    }

    function handlePuzzleSquareClick(sq) {
      if (isLocked || puzzleSolved) return;
      const mode = MODES.puzzle;
      const step = mode.steps[puzzleStage];

      if (selectedSq && selectedSq !== sq) {
        // Check if legal move
        const candidate = game.moves({ square: selectedSq, verbose: true }).find((m) => m.to === sq);
        if (candidate) {
          if (selectedSq === step.from && sq === step.to) {
            const move = game.move({ from: step.from, to: step.to, promotion: 'q' });
            selectedSq = null;
            hintSq = null;
            lastMove = { from: move.from, to: move.to };

            if (move.captured) AudioFX.capture();
            else AudioFX.move();

            if (puzzleStage === 0) {
              isLocked = true;
              noteEl.textContent = step.afterNote;
              movesEl.textContent = '16. Qb8+!!';
              renderBoard();

              setTimeout(() => {
                const reply = game.move({ from: step.replyFrom, to: step.replyTo });
                if (reply) {
                  lastMove = { from: reply.from, to: reply.to };
                  AudioFX.capture();
                }
                puzzleStage = 1;
                isLocked = false;
                movesEl.textContent = '16. Qb8+!! Nxb8 · Your turn (17. ?)';
                statusEl.textContent = 'Mate in 1';
                renderBoard();
              }, 340);
            } else {
              puzzleSolved = true;
              AudioFX.mate();
              statusEl.textContent = 'Checkmate · Solved';
              statusEl.classList.add('is-solved');
              noteEl.textContent = step.afterNote;
              movesEl.textContent = '16. Qb8+!! Nxb8 17. Rd8# (1–0)';
              renderBoard();
            }
            return;
          } else {
            // Valid chess move, wrong tactical move
            selectedSq = null;
            statusEl.textContent = 'Try Again';
            noteEl.textContent =
              puzzleStage === 0
                ? 'Not quite — look for a forcing Queen sacrifice on b8!'
                : 'Almost! Finish the game on the back rank with the rook.';
            boardEl.classList.remove('is-shake');
            void boardEl.offsetWidth;
            boardEl.classList.add('is-shake');
            renderBoard();
            return;
          }
        }
      }

      const piece = game.get(sq);
      if (piece && piece.color === 'w') {
        selectedSq = selectedSq === sq ? null : sq;
      } else {
        selectedSq = null;
      }
      renderBoard();
    }

    function applyOpeningStep(targetStep) {
      const mode = MODES[activeKey];
      if (!mode || mode.type !== 'opening') return;

      const clamped = Math.max(0, Math.min(mode.line.length, targetStep));
      game = new window.Chess();
      lastMove = null;
      const played = [];

      for (let i = 0; i < clamped; i++) {
        const move = game.move(mode.line[i].san);
        if (move) {
          lastMove = { from: move.from, to: move.to };
          played.push(move.san);
        }
      }

      openingStep = clamped;
      if (clamped === 0) {
        noteEl.textContent = 'Starting position — click Next or Auto to step through the theory.';
        movesEl.textContent = 'Starting position';
      } else {
        noteEl.textContent = mode.line[clamped - 1].note;
        const formatted = [];
        for (let i = 0; i < played.length; i += 2) {
          formatted.push(`${i / 2 + 1}. ${played[i]}${played[i + 1] ? ' ' + played[i + 1] : ''}`);
        }
        movesEl.textContent = formatted.join('  ');
        AudioFX.move();
      }
      renderBoard();
    }

    boardEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.sc-square');
      if (!btn) return;
      const sq = btn.dataset.sq;
      if (MODES[activeKey].type === 'puzzle') {
        handlePuzzleSquareClick(sq);
      }
    });

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => loadMode(tab.dataset.showcaseTab));
    });

    btnHint?.addEventListener('click', () => {
      const mode = MODES[activeKey];
      if (mode.type !== 'puzzle' || puzzleSolved || isLocked) return;
      const step = mode.steps[puzzleStage];
      hintSq = { from: step.from, to: step.to };
      selectedSq = step.from;
      renderBoard();
    });

    btnPrev?.addEventListener('click', () => {
      stopAuto();
      applyOpeningStep(openingStep - 1);
    });

    btnNext?.addEventListener('click', () => {
      stopAuto();
      applyOpeningStep(openingStep + 1);
    });

    btnAuto?.addEventListener('click', () => {
      if (autoTimer) {
        stopAuto();
        return;
      }
      const mode = MODES[activeKey];
      if (openingStep >= mode.line.length) {
        applyOpeningStep(0);
      }
      btnAuto.innerHTML = '<i class="fa-solid fa-pause" aria-hidden="true"></i> Pause';
      autoTimer = setInterval(() => {
        if (openingStep >= mode.line.length) {
          stopAuto();
          return;
        }
        applyOpeningStep(openingStep + 1);
      }, 950);
    });

    btnReset?.addEventListener('click', () => loadMode(activeKey));

    loadMode('puzzle');
  }

  /* =========================================================
     Interactive Split Grandmaster Dossier
     ========================================================= */
  function initGrandmasterDossier() {
    const items = document.querySelectorAll('[data-gm-key]');
    if (!items.length) return;

    const imgEl = document.getElementById('gm-dossier-img');
    const nameEl = document.getElementById('gm-dossier-name');
    const ratingEl = document.getElementById('gm-dossier-rating');
    const titleEl = document.getElementById('gm-dossier-title');
    const bioEl = document.getElementById('gm-dossier-bio');
    const openingEl = document.getElementById('gm-dossier-opening');
    const linkEl = document.getElementById('gm-dossier-link');

    const GMS = {
      magnus: {
        name: 'Magnus Carlsen',
        rating: '2882',
        title: 'Norway · 5× World Champion',
        opening: 'Catalan & Sicilian Najdorf',
        bio: 'World No. 1 since July 2011 with the highest recorded rating in history (2882) and a 125-game unbeaten classical streak.',
        img: '/assets/images/a5893af6d372dfebc277c6951223fc90--magnus-carlsen-chess-players.jpg',
        href: '/pages/players/magnus.html',
      },
      hikaru: {
        name: 'Hikaru Nakamura',
        rating: '2816',
        title: 'USA · 5× US Champion',
        opening: "King's Indian & London System",
        bio: 'Five-time United States Champion, Fischer Random World Champion, and one of the sharpest blitz calculators of the modern era.',
        img: '/assets/images/Nakamura_Hikaru_(29290269410)_(cropped)_(cropped).jpg',
        href: '/pages/players/hikaru.html',
      },
      ding: {
        name: 'Ding Liren',
        rating: '2816',
        title: 'China · 17th World Champion',
        opening: 'Catalan & English Opening',
        bio: "Crowned the 17th World Chess Champion in Astana 2023—becoming China's first undisputed classical world titleholder.",
        img: '/assets/images/Ding_Liren_in_2023_(cropped).jpg',
        href: '/pages/players/ding.html',
      },
    };

    function selectGM(key) {
      const gm = GMS[key];
      if (!gm) return;
      items.forEach((btn) => {
        const active = btn.dataset.gmKey === key;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      imgEl.src = gm.img;
      imgEl.alt = `${gm.name} portrait`;
      nameEl.textContent = gm.name;
      ratingEl.textContent = gm.rating;
      titleEl.textContent = gm.title;
      openingEl.textContent = gm.opening;
      bioEl.textContent = gm.bio;
      linkEl.href = gm.href;
    }

    items.forEach((btn) => {
      btn.addEventListener('click', () => selectGM(btn.dataset.gmKey));
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initShowcaseBoard();
      initGrandmasterDossier();
    });
  } else {
    initShowcaseBoard();
    initGrandmasterDossier();
  }
})();
