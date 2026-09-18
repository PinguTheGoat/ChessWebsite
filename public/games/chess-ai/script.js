var board,
    game = new Chess();

var soundEnabled = true;
var currentOrientation = 'white';
var isThinking = false;

/* Web Audio API Sound Effects */
var AudioController = {
    ctx: null,
    init: function() {
        if (!this.ctx) {
            var AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) this.ctx = new AudioCtx();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    },
    playMove: function() {
        if (!soundEnabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            var osc = this.ctx.createOscillator();
            var gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(320, this.ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(140, this.ctx.currentTime + 0.08);
            gain.gain.setValueAtTime(0.25, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.08);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start();
            osc.stop(this.ctx.currentTime + 0.08);
        } catch(e) {}
    },
    playCapture: function() {
        if (!soundEnabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            var osc = this.ctx.createOscillator();
            var gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(180, this.ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(60, this.ctx.currentTime + 0.12);
            gain.gain.setValueAtTime(0.35, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.12);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start();
            osc.stop(this.ctx.currentTime + 0.12);
        } catch(e) {}
    },
    playCheck: function() {
        if (!soundEnabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            var osc = this.ctx.createOscillator();
            var gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(587.33, this.ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(880, this.ctx.currentTime + 0.15);
            gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.18);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start();
            osc.stop(this.ctx.currentTime + 0.18);
        } catch(e) {}
    },
    playGameOver: function(won) {
        if (!soundEnabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            var now = this.ctx.currentTime;
            var freqs = won ? [523.25, 659.25, 783.99] : [392, 329.63, 261.63];
            freqs.forEach(function(freq, idx) {
                var osc = AudioController.ctx.createOscillator();
                var gain = AudioController.ctx.createGain();
                osc.frequency.setValueAtTime(freq, now + idx * 0.12);
                gain.gain.setValueAtTime(0.25, now + idx * 0.12);
                gain.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.12 + 0.22);
                osc.connect(gain);
                gain.connect(AudioController.ctx.destination);
                osc.start(now + idx * 0.12);
                osc.stop(now + idx * 0.12 + 0.22);
            });
        } catch(e) {}
    }
};

/* Minimax & Evaluation */
var minimaxRoot = function(depth, game, isMaximisingPlayer) {
    var newGameMoves = game.ugly_moves();
    var bestMove = -9999;
    var bestMoveFound;

    for (var i = 0; i < newGameMoves.length; i++) {
        var newGameMove = newGameMoves[i];
        game.ugly_move(newGameMove);
        var value = minimax(depth - 1, game, -10000, 10000, !isMaximisingPlayer);
        game.undo();
        if (value >= bestMove) {
            bestMove = value;
            bestMoveFound = newGameMove;
        }
    }
    return bestMoveFound;
};

var minimax = function(depth, game, alpha, beta, isMaximisingPlayer) {
    positionCount++;
    if (depth === 0) {
        return -evaluateBoard(game.board());
    }

    var newGameMoves = game.ugly_moves();

    if (isMaximisingPlayer) {
        var bestMove = -9999;
        for (var i = 0; i < newGameMoves.length; i++) {
            game.ugly_move(newGameMoves[i]);
            bestMove = Math.max(bestMove, minimax(depth - 1, game, alpha, beta, !isMaximisingPlayer));
            game.undo();
            alpha = Math.max(alpha, bestMove);
            if (beta <= alpha) {
                return bestMove;
            }
        }
        return bestMove;
    } else {
        var bestMove = 9999;
        for (var i = 0; i < newGameMoves.length; i++) {
            game.ugly_move(newGameMoves[i]);
            bestMove = Math.min(bestMove, minimax(depth - 1, game, alpha, beta, !isMaximisingPlayer));
            game.undo();
            beta = Math.min(beta, bestMove);
            if (beta <= alpha) {
                return bestMove;
            }
        }
        return bestMove;
    }
};

var evaluateBoard = function(board) {
    var totalEvaluation = 0;
    for (var i = 0; i < 8; i++) {
        for (var j = 0; j < 8; j++) {
            totalEvaluation = totalEvaluation + getPieceValue(board[i][j], i ,j);
        }
    }
    return totalEvaluation;
};

var reverseArray = function(array) {
    return array.slice().reverse();
};

var pawnEvalWhite =
    [
        [0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0],
        [5.0,  5.0,  5.0,  5.0,  5.0,  5.0,  5.0,  5.0],
        [1.0,  1.0,  2.0,  3.0,  3.0,  2.0,  1.0,  1.0],
        [0.5,  0.5,  1.0,  2.5,  2.5,  1.0,  0.5,  0.5],
        [0.0,  0.0,  0.0,  2.0,  2.0,  0.0,  0.0,  0.0],
        [0.5, -0.5, -1.0,  0.0,  0.0, -1.0, -0.5,  0.5],
        [0.5,  1.0, 1.0,  -2.0, -2.0,  1.0,  1.0,  0.5],
        [0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0]
    ];

var pawnEvalBlack = reverseArray(pawnEvalWhite);

var knightEval =
    [
        [-5.0, -4.0, -3.0, -3.0, -3.0, -3.0, -4.0, -5.0],
        [-4.0, -2.0,  0.0,  0.0,  0.0,  0.0, -2.0, -4.0],
        [-3.0,  0.0,  1.0,  1.5,  1.5,  1.0,  0.0, -3.0],
        [-3.0,  0.5,  1.5,  2.0,  2.0,  1.5,  0.5, -3.0],
        [-3.0,  0.0,  1.5,  2.0,  2.0,  1.5,  0.0, -3.0],
        [-3.0,  0.5,  1.0,  1.5,  1.5,  1.0,  0.5, -3.0],
        [-4.0, -2.0,  0.0,  0.5,  0.5,  0.0, -2.0, -4.0],
        [-5.0, -4.0, -3.0, -3.0, -3.0, -3.0, -4.0, -5.0]
    ];

var bishopEvalWhite = [
    [ -2.0, -1.0, -1.0, -1.0, -1.0, -1.0, -1.0, -2.0],
    [ -1.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0, -1.0],
    [ -1.0,  0.0,  0.5,  1.0,  1.0,  0.5,  0.0, -1.0],
    [ -1.0,  0.5,  0.5,  1.0,  1.0,  0.5,  0.5, -1.0],
    [ -1.0,  0.0,  1.0,  1.0,  1.0,  1.0,  0.0, -1.0],
    [ -1.0,  1.0,  1.0,  1.0,  1.0,  1.0,  1.0, -1.0],
    [ -1.0,  0.5,  0.0,  0.0,  0.0,  0.0,  0.5, -1.0],
    [ -2.0, -1.0, -1.0, -1.0, -1.0, -1.0, -1.0, -2.0]
];

var bishopEvalBlack = reverseArray(bishopEvalWhite);

var rookEvalWhite = [
    [  0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0],
    [  0.5,  1.0,  1.0,  1.0,  1.0,  1.0,  1.0,  0.5],
    [ -0.5,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0, -0.5],
    [ -0.5,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0, -0.5],
    [ -0.5,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0, -0.5],
    [ -0.5,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0, -0.5],
    [ -0.5,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0, -0.5],
    [  0.0,   0.0, 0.0,  0.5,  0.5,  0.0,  0.0,  0.0]
];

var rookEvalBlack = reverseArray(rookEvalWhite);

var evalQueen = [
    [ -2.0, -1.0, -1.0, -0.5, -0.5, -1.0, -1.0, -2.0],
    [ -1.0,  0.0,  0.0,  0.0,  0.0,  0.0,  0.0, -1.0],
    [ -1.0,  0.0,  0.5,  0.5,  0.5,  0.5,  0.0, -1.0],
    [ -0.5,  0.0,  0.5,  0.5,  0.5,  0.5,  0.0, -0.5],
    [  0.0,  0.0,  0.5,  0.5,  0.5,  0.5,  0.0, -0.5],
    [ -1.0,  0.5,  0.5,  0.5,  0.5,  0.5,  0.0, -1.0],
    [ -1.0,  0.0,  0.5,  0.0,  0.0,  0.0,  0.0, -1.0],
    [ -2.0, -1.0, -1.0, -0.5, -0.5, -1.0, -1.0, -2.0]
];

var kingEvalWhite = [
    [ -3.0, -4.0, -4.0, -5.0, -5.0, -4.0, -4.0, -3.0],
    [ -3.0, -4.0, -4.0, -5.0, -5.0, -4.0, -4.0, -3.0],
    [ -3.0, -4.0, -4.0, -5.0, -5.0, -4.0, -4.0, -3.0],
    [ -3.0, -4.0, -4.0, -5.0, -5.0, -4.0, -4.0, -3.0],
    [ -2.0, -3.0, -3.0, -4.0, -4.0, -3.0, -3.0, -2.0],
    [ -1.0, -2.0, -2.0, -2.0, -2.0, -2.0, -2.0, -1.0],
    [  2.0,  2.0,  0.0,  0.0,  0.0,  0.0,  2.0,  2.0 ],
    [  2.0,  3.0,  1.0,  0.0,  0.0,  1.0,  3.0,  2.0 ]
];

var kingEvalBlack = reverseArray(kingEvalWhite);

var getPieceValue = function (piece, x, y) {
    if (piece === null) {
        return 0;
    }
    var getAbsoluteValue = function (piece, isWhite, x ,y) {
        if (piece.type === 'p') {
            return 10 + ( isWhite ? pawnEvalWhite[y][x] : pawnEvalBlack[y][x] );
        } else if (piece.type === 'r') {
            return 50 + ( isWhite ? rookEvalWhite[y][x] : rookEvalBlack[y][x] );
        } else if (piece.type === 'n') {
            return 30 + knightEval[y][x];
        } else if (piece.type === 'b') {
            return 30 + ( isWhite ? bishopEvalWhite[y][x] : bishopEvalBlack[y][x] );
        } else if (piece.type === 'q') {
            return 90 + evalQueen[y][x];
        } else if (piece.type === 'k') {
            return 900 + ( isWhite ? kingEvalWhite[y][x] : kingEvalBlack[y][x] );
        }
        return 0;
    };

    var absoluteValue = getAbsoluteValue(piece, piece.color === 'w', x ,y);
    return piece.color === 'w' ? absoluteValue : -absoluteValue;
};

/* Evaluation Bar & UI Helpers */
var updateEvalBar = function() {
    var rawEval = evaluateBoard(game.board());
    var score = rawEval / 10;
    // Map score (-10 to +10) into percentage (5% to 95%)
    var percent = Math.max(5, Math.min(95, 50 + (score * 4)));
    $('#eval-bar-fill').css('height', percent + '%');
    var displayScore = (score > 0 ? '+' : '') + score.toFixed(1);
    $('#eval-score').text(displayScore);
};

var updateStatus = function(overrideText, isAi) {
    var $badge = $('#status-badge');
    if (isAi) {
        $badge.addClass('ai-turn').text('AI is thinking...');
        return;
    }
    $badge.removeClass('ai-turn');

    if (overrideText) {
        $badge.text(overrideText);
        return;
    }

    if (game.in_checkmate()) {
        $badge.text('Checkmate!');
    } else if (game.in_draw()) {
        $badge.text('Draw!');
    } else if (game.in_check()) {
        $badge.text((game.turn() === 'w' ? 'White' : 'Black') + ' is in check!');
    } else {
        $badge.text((game.turn() === 'w' ? 'White' : 'Black') + ' to move');
    }
};

var showGameOverModal = function(title, message, icon, won) {
    $('#modal-title').text(title);
    $('#modal-message').text(message);
    $('#modal-icon').text(icon || '🏆');
    $('#game-over-modal').fadeIn(200);
    AudioController.playGameOver(won);
};

var checkGameOverState = function() {
    if (game.in_checkmate()) {
        var winnerIsPlayer = (game.turn() !== (currentOrientation === 'white' ? 'w' : 'b'));
        if (winnerIsPlayer) {
            showGameOverModal('Victory! 🎉', 'You defeated the AI by checkmate!', '🏆', true);
        } else {
            showGameOverModal('Checkmate 🤖', 'The AI won by checkmate. Better luck next time!', '💀', false);
        }
        return true;
    }
    if (game.in_draw()) {
        var reason = 'Draw';
        if (game.in_stalemate()) reason = 'Stalemate - No legal moves available.';
        else if (game.in_threefold_repetition()) reason = 'Draw by threefold repetition.';
        else if (game.insufficient_material()) reason = 'Draw by insufficient material.';
        showGameOverModal('Game Drawn 🤝', reason, '🤝', false);
        return true;
    }
    return false;
};

/* Board & AI Interaction */
var onDragStart = function (source, piece, position, orientation) {
    if (game.game_over() || isThinking) {
        return false;
    }
    // Only allow dragging player's pieces
    var playerColor = currentOrientation === 'white' ? 'w' : 'b';
    if ((playerColor === 'w' && piece.search(/^b/) !== -1) ||
        (playerColor === 'b' && piece.search(/^w/) !== -1)) {
        return false;
    }
};

var makeBestMove = function () {
    if (game.game_over()) return;

    var bestMove = getBestMove(game);
    if (!bestMove) {
        checkGameOverState();
        return;
    }

    var moveObj = game.ugly_move(bestMove);
    board.position(game.fen());
    renderMoveHistory(game.history());
    updateEvalBar();
    isThinking = false;

    if (moveObj && moveObj.captured) {
        AudioController.playCapture();
    } else {
        AudioController.playMove();
    }

    if (game.in_check()) {
        AudioController.playCheck();
    }

    if (!checkGameOverState()) {
        updateStatus();
    }
};

var positionCount;
var getBestMove = function (game) {
    positionCount = 0;
    var depth = parseInt($('#search-depth').val(), 10) || 3;

    var d = new Date().getTime();
    var bestMove = minimaxRoot(depth, game, true);
    var d2 = new Date().getTime();
    var moveTime = (d2 - d);
    var positionsPerS = moveTime > 0 ? Math.round(positionCount * 1000 / moveTime) : positionCount * 1000;

    $('#position-count').text(positionCount);
    $('#time').text((moveTime / 1000).toFixed(2) + 's');
    $('#positions-per-s').text(positionsPerS.toLocaleString() + ' /s');
    return bestMove;
};

var renderMoveHistory = function (moves) {
    var $history = $('#move-history').empty();
    if (!moves || moves.length === 0) {
        $history.append('<p class="history-placeholder">Moves will appear here...</p>');
        return;
    }

    for (var i = 0; i < moves.length; i += 2) {
        var moveNum = (i / 2 + 1) + '.';
        var whiteMove = moves[i] || '';
        var blackMove = moves[i + 1] || '';
        var rowHtml = '<div class="move-row">' +
            '<span class="move-num">' + moveNum + '</span>' +
            '<span class="move-white">' + whiteMove + '</span>' +
            '<span class="move-black">' + blackMove + '</span>' +
            '</div>';
        $history.append(rowHtml);
    }
    $history.scrollTop($history[0].scrollHeight);
};

var onDrop = function (source, target) {
    var move = game.move({
        from: source,
        to: target,
        promotion: 'q'
    });

    removeGreySquares();
    if (move === null) {
        return 'snapback';
    }

    if (move.captured) {
        AudioController.playCapture();
    } else {
        AudioController.playMove();
    }

    if (game.in_check()) {
        AudioController.playCheck();
    }

    renderMoveHistory(game.history());
    updateEvalBar();

    if (checkGameOverState()) {
        return;
    }

    isThinking = true;
    updateStatus(null, true);
    window.setTimeout(makeBestMove, 250);
};

var onSnapEnd = function () {
    board.position(game.fen());
};

var onMouseoverSquare = function(square, piece) {
    if (isThinking) return;
    var moves = game.moves({
        square: square,
        verbose: true
    });

    if (moves.length === 0) return;

    greySquare(square);
    for (var i = 0; i < moves.length; i++) {
        greySquare(moves[i].to);
    }
};

var onMouseoutSquare = function(square, piece) {
    removeGreySquares();
};

var removeGreySquares = function() {
    $('#board .square-55d63').css('background', '');
};

var greySquare = function(square) {
    var squareEl = $('#board .square-' + square);
    var background = squareEl.hasClass('black-3c85d') ? '#696969' : '#a9a9a9';
    squareEl.css('background', background);
};

var resetGame = function() {
    game.reset();
    board.start();
    board.orientation(currentOrientation);
    $('#game-over-modal').fadeOut(150);
    renderMoveHistory([]);
    updateEvalBar();
    $('#position-count').text('0');
    $('#time').text('0s');
    $('#positions-per-s').text('0 /s');
    isThinking = false;
    updateStatus();

    // If playing as black, AI should make the opening white move
    if (currentOrientation === 'black') {
        isThinking = true;
        updateStatus(null, true);
        window.setTimeout(makeBestMove, 400);
    }
};

var undoMove = function() {
    if (isThinking) return;
    // Undo AI move and player move
    game.undo();
    game.undo();
    board.position(game.fen());
    renderMoveHistory(game.history());
    updateEvalBar();
    updateStatus();
    $('#game-over-modal').fadeOut(150);
};

var flipBoard = function() {
    currentOrientation = currentOrientation === 'white' ? 'black' : 'white';
    board.orientation(currentOrientation);
    if (game.history().length === 0 && currentOrientation === 'black') {
        isThinking = true;
        updateStatus(null, true);
        window.setTimeout(makeBestMove, 400);
    }
};

/* Event Listeners */
$('#btn-new-game, #modal-restart-btn').on('click', resetGame);
$('#btn-undo').on('click', undoMove);
$('#btn-flip').on('click', flipBoard);
$('#btn-sound').on('click', function() {
    soundEnabled = !soundEnabled;
    $(this).html('<i class="fa-solid ' + (soundEnabled ? 'fa-volume-high' : 'fa-volume-xmark') + '"></i>');
});

var cfg = {
    draggable: true,
    position: 'start',
    onDragStart: onDragStart,
    onDrop: onDrop,
    onMouseoutSquare: onMouseoutSquare,
    onMouseoverSquare: onMouseoverSquare,
    onSnapEnd: onSnapEnd
};

board = ChessBoard('board', cfg);
updateEvalBar();
updateStatus();
