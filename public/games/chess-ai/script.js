/* =====================================================================
   Stockfish 19 WASM Web Worker + Chessboard UI Controller
   ===================================================================== */
var board = null;
var game = new Chess();

var soundEnabled = true;
var currentOrientation = 'white';
var isThinking = false;
var selectedSquare = null;
var lastMove = null;
var hintSquares = null;

var STRENGTH_PRESETS = {
  beginner: { label: 'Beginner (~800)', options: ['setoption name UCI_LimitStrength value false', 'setoption name Skill Level value 0'], go: 'go depth 3 movetime 150' },
  casual:   { label: 'Casual (~1200)', options: ['setoption name UCI_LimitStrength value false', 'setoption name Skill Level value 4'], go: 'go depth 6 movetime 250' },
  club:     { label: 'Club (1600)', options: ['setoption name UCI_LimitStrength value true', 'setoption name UCI_Elo value 1600'], go: 'go movetime 450' },
  master:   { label: 'Master (2000)', options: ['setoption name UCI_LimitStrength value true', 'setoption name UCI_Elo value 2000'], go: 'go movetime 700' },
  gm:       { label: 'Grandmaster (2600)', options: ['setoption name UCI_LimitStrength value true', 'setoption name UCI_Elo value 2600'], go: 'go movetime 900' },
  max:      { label: 'Stockfish 19 Max', options: ['setoption name UCI_LimitStrength value false', 'setoption name Skill Level value 20'], go: 'go movetime 1200' },
};

/* Web Audio API Sound Effects */
var AudioController = {
  ctx: null,
  init: function () {
    if (!this.ctx) {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  },
  playMove: function () {
    if (!soundEnabled) return;
    this.init();
    if (!this.ctx) return;
    try {
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(300, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(140, this.ctx.currentTime + 0.07);
      gain.gain.setValueAtTime(0.22, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.07);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.07);
    } catch (e) {}
  },
  playCapture: function () {
    if (!soundEnabled) return;
    this.init();
    if (!this.ctx) return;
    try {
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(65, this.ctx.currentTime + 0.11);
      gain.gain.setValueAtTime(0.28, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.11);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.11);
    } catch (e) {}
  },
  playCheck: function () {
    if (!soundEnabled) return;
    this.init();
    if (!this.ctx) return;
    try {
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, this.ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.24, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.17);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.17);
    } catch (e) {}
  },
  playGameOver: function (won) {
    if (!soundEnabled) return;
    this.init();
    if (!this.ctx) return;
    try {
      var now = this.ctx.currentTime;
      var freqs = won ? [523.25, 659.25, 783.99] : [392, 329.63, 261.63];
      freqs.forEach(function (freq, idx) {
        var osc = AudioController.ctx.createOscillator();
        var gain = AudioController.ctx.createGain();
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);
        gain.gain.setValueAtTime(0.22, now + idx * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.12 + 0.2);
        osc.connect(gain);
        gain.connect(AudioController.ctx.destination);
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.2);
      });
    } catch (e) {}
  },
};

/* Stockfish 19 WASM Web Worker Wrapper */
var StockfishEngine = {
  worker: null,
  ready: false,
  searchId: 0,
  activeRequest: null,
  pendingQueue: [],

  init: function () {
    var self = this;
    try {
      this.worker = new Worker('/games/chess-ai/engine/stockfish-19-lite-single.js');
    } catch (err) {
      $('#engine-ready-tag').text('Engine Error');
      return;
    }

    this.worker.onmessage = function (e) {
      var line = typeof e.data === 'string' ? e.data : String(e.data || '');
      self.handleLine(line.trim());
    };

    this.worker.onerror = function () {
      $('#engine-ready-tag').text('Worker Error');
    };

    this.send('uci');
  },

  send: function (cmd) {
    if (this.worker) {
      this.worker.postMessage(cmd);
    }
  },

  handleLine: function (line) {
    if (!line) return;

    if (line === 'uciok') {
      this.send('isready');
      return;
    }

    if (line === 'readyok') {
      this.ready = true;
      $('#engine-ready-tag').text('Stockfish 19 Ready').addClass('tag-sage');
      if (this.pendingQueue.length > 0) {
        var nextReq = this.pendingQueue.shift();
        this.runRequest(nextReq);
      }
      return;
    }

    if (line.indexOf('info ') === 0 && this.activeRequest) {
      this.parseInfo(line, this.activeRequest);
      return;
    }

    if (line.indexOf('bestmove ') === 0) {
      var match = line.match(/^bestmove\s+(\S+)/);
      var bestMove = match ? match[1] : null;
      var req = this.activeRequest;
      this.activeRequest = null;
      if (req && req.id === this.searchId && typeof req.onComplete === 'function') {
        req.onComplete(bestMove);
      }
    }
  },

  parseInfo: function (line, req) {
    var depthMatch = line.match(/\bdepth\s+(\d+)/);
    var nodesMatch = line.match(/\bnodes\s+(\d+)/);
    var npsMatch = line.match(/\bnps\s+(\d+)/);
    var scoreMatch = line.match(/\bscore\s+(cp|mate)\s+(-?\d+)/);
    var pvMatch = line.match(/\bpv\s+(.+)$/);

    if (depthMatch) {
      $('#engine-depth').text(depthMatch[1]);
    }
    if (nodesMatch) {
      $('#position-count').text(parseInt(nodesMatch[1], 10).toLocaleString());
    }
    if (npsMatch) {
      var knps = Math.round(parseInt(npsMatch[1], 10) / 1000);
      $('#positions-per-s').text(knps.toLocaleString() + ' kN/s');
    }

    if (scoreMatch) {
      var type = scoreMatch[1];
      var rawVal = parseInt(scoreMatch[2], 10);
      var turnSign = req.turn === 'b' ? -1 : 1;
      var whiteVal = rawVal * turnSign;
      updateEvalDisplay(type, whiteVal);
    }

    if (pvMatch) {
      var sanLine = uciLineToSan(req.fen, pvMatch[1], 6);
      if (sanLine) {
        $('#engine-pv').text(sanLine);
      }
    }
  },

  requestMove: function (fen, turn, presetKey, onComplete) {
    this.searchId += 1;
    var req = {
      id: this.searchId,
      fen: fen,
      turn: turn,
      presetKey: presetKey,
      onComplete: onComplete,
    };

    if (!this.ready) {
      this.pendingQueue = [req];
      return;
    }

    if (this.activeRequest) {
      this.send('stop');
    }
    this.runRequest(req);
  },

  runRequest: function (req) {
    this.activeRequest = req;
    var preset = STRENGTH_PRESETS[req.presetKey] || STRENGTH_PRESETS.club;
    for (var i = 0; i < preset.options.length; i++) {
      this.send(preset.options[i]);
    }
    this.send('position fen ' + req.fen);
    this.send(preset.go);
  },

  requestHint: function (fen, turn, onComplete) {
    this.searchId += 1;
    var req = {
      id: this.searchId,
      fen: fen,
      turn: turn,
      presetKey: 'max',
      onComplete: onComplete,
    };
    if (!this.ready) return;
    if (this.activeRequest) {
      this.send('stop');
    }
    this.activeRequest = req;
    this.send('setoption name UCI_LimitStrength value false');
    this.send('setoption name Skill Level value 20');
    this.send('position fen ' + fen);
    this.send('go depth 11 movetime 450');
  },

  stopAndReset: function () {
    this.searchId += 1;
    this.activeRequest = null;
    this.pendingQueue = [];
    if (this.ready) {
      this.send('stop');
      this.send('ucinewgame');
    }
  },
};

function uciLineToSan(fen, uciStr, maxPlies) {
  var tokens = uciStr.trim().split(/\s+/).slice(0, maxPlies || 6);
  var temp = new Chess(fen);
  var out = [];
  for (var i = 0; i < tokens.length; i++) {
    var uci = tokens[i];
    if (uci.length < 4) break;
    var move = temp.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : 'q',
    });
    if (!move) break;
    out.push(move.san);
  }
  return out.join(' ');
}

function updateEvalDisplay(type, whiteVal) {
  var fillPercent = 50;
  var scoreText = '0.0';
  var pillText = '0.00';

  if (type === 'mate') {
    if (whiteVal > 0) {
      fillPercent = 98;
      scoreText = 'M' + whiteVal;
      pillText = '+M' + whiteVal;
    } else {
      fillPercent = 2;
      scoreText = '-M' + Math.abs(whiteVal);
      pillText = '-M' + Math.abs(whiteVal);
    }
  } else {
    var pawns = whiteVal / 100;
    var clamped = Math.max(-10, Math.min(10, pawns));
    fillPercent = Math.max(4, Math.min(96, 50 + clamped * 4.5));
    scoreText = (pawns > 0 ? '+' : '') + pawns.toFixed(1);
    pillText = (pawns > 0 ? '+' : '') + pawns.toFixed(2);
  }

  $('#eval-bar-fill').css('height', fillPercent + '%');
  $('#eval-score').text(scoreText);
  $('#pv-score-pill').text(pillText);
}

/* Captured Pieces & Material Calculation */
function renderCaptured() {
  var startCounts = {
    w: { p: 8, n: 2, b: 2, r: 2, q: 1 },
    b: { p: 8, n: 2, b: 2, r: 2, q: 1 },
  };
  var values = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  var current = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
  };

  var grid = game.board();
  for (var r = 0; r < 8; r++) {
    for (var c = 0; c < 8; c++) {
      var sq = grid[r][c];
      if (sq && sq.type !== 'k') {
        current[sq.color][sq.type] += 1;
      }
    }
  }

  var capturedByWhite = [];
  var capturedByBlack = [];
  var whiteMat = 0;
  var blackMat = 0;
  var order = ['q', 'r', 'b', 'n', 'p'];

  order.forEach(function (t) {
    whiteMat += current.w[t] * values[t];
    blackMat += current.b[t] * values[t];

    var lostBlack = Math.max(0, startCounts.b[t] - current.b[t]);
    for (var i = 0; i < lostBlack; i++) capturedByWhite.push('b' + t.toUpperCase());

    var lostWhite = Math.max(0, startCounts.w[t] - current.w[t]);
    for (var j = 0; j < lostWhite; j++) capturedByBlack.push('w' + t.toUpperCase());
  });

  var diff = whiteMat - blackMat;
  var topIsBlack = currentOrientation === 'white';
  var topCaptured = topIsBlack ? capturedByBlack : capturedByWhite;
  var bottomCaptured = topIsBlack ? capturedByWhite : capturedByBlack;

  function makeImgs(list) {
    return list
      .map(function (code) {
        return '<img src="/games/chess-ai/img/chesspieces/wikipedia/' + code + '.png" alt="">';
      })
      .join('');
  }

  $('#top-captured').html(makeImgs(topCaptured));
  $('#bottom-captured').html(makeImgs(bottomCaptured));

  $('#top-material').text('');
  $('#bottom-material').text('');
  if (diff > 0) {
    (topIsBlack ? $('#bottom-material') : $('#top-material')).text('+' + diff);
  } else if (diff < 0) {
    (topIsBlack ? $('#top-material') : $('#bottom-material')).text('+' + Math.abs(diff));
  }

  $('#top-player-name').text('Stockfish 19');
  $('#bottom-player-name').text('You');
  $('#top-color-dot')
    .removeClass('player-color-dot--white player-color-dot--black')
    .addClass(topIsBlack ? 'player-color-dot--black' : 'player-color-dot--white');
  $('#bottom-color-dot')
    .removeClass('player-color-dot--white player-color-dot--black')
    .addClass(topIsBlack ? 'player-color-dot--white' : 'player-color-dot--black');
}

/* Square Highlights */
function clearBoardHighlights() {
  $('#board .square-55d63').removeClass(
    'square-selected square-last-move square-legal-dot square-hint square-in-check'
  );
}

function applyBoardHighlights() {
  clearBoardHighlights();

  if (lastMove) {
    $('#board .square-' + lastMove.from).addClass('square-last-move');
    $('#board .square-' + lastMove.to).addClass('square-last-move');
  }

  if (hintSquares) {
    $('#board .square-' + hintSquares.from).addClass('square-hint');
    $('#board .square-' + hintSquares.to).addClass('square-hint');
  }

  if (selectedSquare) {
    $('#board .square-' + selectedSquare).addClass('square-selected');
    var legal = game.moves({ square: selectedSquare, verbose: true });
    for (var i = 0; i < legal.length; i++) {
      $('#board .square-' + legal[i].to).addClass('square-legal-dot');
    }
  }

  if (game.in_check()) {
    var turnColor = game.turn();
    var boardArr = game.board();
    var files = 'abcdefgh';
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        var piece = boardArr[r][c];
        if (piece && piece.type === 'k' && piece.color === turnColor) {
          var kingSq = files[c] + (8 - r);
          $('#board .square-' + kingSq).addClass('square-in-check');
        }
      }
    }
  }
}

function updateStatus(customText, thinking) {
  var $badge = $('#status-badge');
  if (thinking) {
    $badge.text('Stockfish 19 thinking…').addClass('ai-turn');
    return;
  }
  $badge.removeClass('ai-turn');
  if (customText) {
    $badge.text(customText);
    return;
  }
  var turnName = game.turn() === 'w' ? 'White to move' : 'Black to move';
  if (game.in_check()) turnName += ' · Check';
  $badge.text(turnName);
}

function checkGameOverState() {
  if (!game.game_over()) return false;

  var title = 'Game Over';
  var kicker = 'Match Complete';
  var msg = 'The game has ended.';
  var playerColor = currentOrientation === 'white' ? 'w' : 'b';
  var won = false;

  if (game.in_checkmate()) {
    var winnerIsWhite = game.turn() === 'b';
    won = (winnerIsWhite && playerColor === 'w') || (!winnerIsWhite && playerColor === 'b');
    title = won ? 'Victory by Checkmate' : 'Checkmate';
    kicker = won ? 'You Defeated Stockfish' : 'Engine Wins';
    msg = (winnerIsWhite ? 'White' : 'Black') + ' delivered checkmate.';
    updateStatus((winnerIsWhite ? 'White' : 'Black') + ' wins');
  } else if (game.in_stalemate()) {
    title = 'Draw by Stalemate';
    kicker = 'Drawn Game';
    msg = 'No legal moves remain.';
    updateStatus('Draw · Stalemate');
  } else if (game.in_threefold_repetition()) {
    title = 'Draw by Repetition';
    kicker = 'Drawn Game';
    msg = 'Position repeated three times.';
    updateStatus('Draw · Repetition');
  } else if (game.insufficient_material()) {
    title = 'Draw — Insufficient Material';
    kicker = 'Drawn Game';
    msg = 'Neither side can force checkmate.';
    updateStatus('Draw');
  } else {
    title = 'Draw (50-Move Rule)';
    kicker = 'Drawn Game';
    msg = 'Fifty moves without capture or pawn advance.';
    updateStatus('Draw');
  }

  AudioController.playGameOver(won);
  $('#modal-kicker').text(kicker);
  $('#modal-title').text(title);
  $('#modal-message').text(msg);
  $('#game-over-modal').fadeIn(180);
  return true;
}

function renderMoveHistory() {
  var moves = game.history();
  var $history = $('#move-history').empty();
  $('#move-count-label').text(moves.length + (moves.length === 1 ? ' move' : ' moves'));

  if (!moves.length) {
    $history.append('<p class="history-placeholder">Click or drag a piece to start.</p>');
    return;
  }

  for (var i = 0; i < moves.length; i += 2) {
    var rowHtml =
      '<div class="move-row">' +
      '<span class="move-num">' + (i / 2 + 1) + '.</span>' +
      '<span>' + (moves[i] || '') + '</span>' +
      '<span>' + (moves[i + 1] || '') + '</span>' +
      '</div>';
    $history.append(rowHtml);
  }
  $history.scrollTop($history[0].scrollHeight);
}

function triggerStockfishMove() {
  if (game.game_over()) return;
  isThinking = true;
  selectedSquare = null;
  hintSquares = null;
  updateStatus(null, true);

  var presetKey = $('#search-depth').val() || 'club';
  StockfishEngine.requestMove(game.fen(), game.turn(), presetKey, function (uci) {
    isThinking = false;
    if (!uci || uci === '(none)') {
      checkGameOverState();
      return;
    }

    var moveObj = game.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : 'q',
    });

    if (!moveObj) return;

    lastMove = { from: moveObj.from, to: moveObj.to };
    board.position(game.fen());
    renderMoveHistory();
    renderCaptured();
    applyBoardHighlights();

    if (moveObj.captured) AudioController.playCapture();
    else AudioController.playMove();
    if (game.in_check()) AudioController.playCheck();

    if (!checkGameOverState()) {
      updateStatus();
    }
  });
}

function attemptPlayerMove(from, to) {
  var move = game.move({
    from: from,
    to: to,
    promotion: 'q',
  });

  if (move === null) return false;

  selectedSquare = null;
  hintSquares = null;
  lastMove = { from: move.from, to: move.to };

  if (move.captured) AudioController.playCapture();
  else AudioController.playMove();
  if (game.in_check()) AudioController.playCheck();

  board.position(game.fen());
  renderMoveHistory();
  renderCaptured();
  applyBoardHighlights();

  if (!checkGameOverState()) {
    triggerStockfishMove();
  }
  return true;
}

/* ChessboardJS Drag & Click Handlers */
function onDragStart(source, piece) {
  if (isThinking || game.game_over()) return false;
  var playerColor = currentOrientation === 'white' ? 'w' : 'b';
  if (game.turn() !== playerColor) return false;
  if (piece.charAt(0) !== playerColor) return false;
  selectedSquare = source;
  applyBoardHighlights();
  return true;
}

function onDrop(source, target) {
  if (source === target) {
    return 'snapback';
  }
  if (!attemptPlayerMove(source, target)) {
    return 'snapback';
  }
}

function onSnapEnd() {
  board.position(game.fen());
}

/* Click-to-Move Support */
$('#board').on('click', '.square-55d63', function () {
  if (isThinking || game.game_over()) return;
  var playerColor = currentOrientation === 'white' ? 'w' : 'b';
  if (game.turn() !== playerColor) return;

  var sq = $(this).data('square');
  if (!sq) return;

  if (selectedSquare && selectedSquare !== sq) {
    if (attemptPlayerMove(selectedSquare, sq)) {
      return;
    }
  }

  var piece = game.get(sq);
  if (piece && piece.color === playerColor) {
    selectedSquare = selectedSquare === sq ? null : sq;
  } else {
    selectedSquare = null;
  }
  applyBoardHighlights();
});

function resetGame() {
  StockfishEngine.stopAndReset();
  isThinking = false;
  selectedSquare = null;
  lastMove = null;
  hintSquares = null;
  game.reset();
  board.start();
  board.orientation(currentOrientation);
  $('#game-over-modal').fadeOut(150);
  renderMoveHistory();
  renderCaptured();
  applyBoardHighlights();
  updateEvalDisplay('cp', 0);
  $('#engine-depth').text('—');
  $('#position-count').text('0');
  $('#positions-per-s').text('0 kN/s');
  $('#engine-pv').text('Waiting for first move…');
  updateStatus();

  if (currentOrientation === 'black') {
    triggerStockfishMove();
  }
}

function undoMove() {
  if (isThinking) return;
  game.undo();
  game.undo();
  selectedSquare = null;
  hintSquares = null;
  var hist = game.history({ verbose: true });
  lastMove = hist.length ? { from: hist[hist.length - 1].from, to: hist[hist.length - 1].to } : null;
  board.position(game.fen());
  renderMoveHistory();
  renderCaptured();
  applyBoardHighlights();
  updateStatus();
  $('#game-over-modal').fadeOut(150);
}

function flipBoard() {
  currentOrientation = currentOrientation === 'white' ? 'black' : 'white';
  board.orientation(currentOrientation);
  renderCaptured();
  applyBoardHighlights();
  if (game.history().length === 0 && currentOrientation === 'black' && !isThinking) {
    triggerStockfishMove();
  }
}

$('#btn-new-game, #modal-restart-btn').on('click', resetGame);
$('#modal-inspect-btn').on('click', function () {
  $('#game-over-modal').fadeOut(150);
});
$('#game-over-modal').on('click', function (e) {
  if (e.target === this) $(this).fadeOut(150);
});
$(document).on('keydown', function (e) {
  if (e.key === 'Escape' && $('#game-over-modal').is(':visible')) {
    $('#game-over-modal').fadeOut(150);
  }
});
$('#btn-undo').on('click', undoMove);
$('#btn-flip').on('click', flipBoard);
$('#btn-hint').on('click', function () {
  if (isThinking || game.game_over()) return;
  updateStatus('Calculating hint…', true);
  StockfishEngine.requestHint(game.fen(), game.turn(), function (uci) {
    updateStatus();
    if (uci && uci.length >= 4) {
      hintSquares = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
      applyBoardHighlights();
    }
  });
});
$('#btn-sound').on('click', function () {
  soundEnabled = !soundEnabled;
  $(this).attr('aria-pressed', String(soundEnabled));
  $(this).html(
    '<i class="fa-solid ' + (soundEnabled ? 'fa-volume-high' : 'fa-volume-xmark') + '" aria-hidden="true"></i>' +
    '<span>' + (soundEnabled ? 'Sound' : 'Muted') + '</span>'
  );
});

board = ChessBoard('board', {
  draggable: true,
  position: 'start',
  pieceTheme: '/games/chess-ai/img/chesspieces/wikipedia/{piece}.png',
  onDragStart: onDragStart,
  onDrop: onDrop,
  onSnapEnd: onSnapEnd,
});

$(window).on('resize', function () {
  if (board && typeof board.resize === 'function') {
    board.resize();
    applyBoardHighlights();
  }
});

renderCaptured();
updateEvalDisplay('cp', 0);
updateStatus();
StockfishEngine.init();
