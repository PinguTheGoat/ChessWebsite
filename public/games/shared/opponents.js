/* Six opponents. Ratings are approximate. slip is the chance of a random legal move. */
const limit = (elo) => ['setoption name UCI_LimitStrength value true', `setoption name UCI_Elo value ${elo}`];
const skill = (n) => ['setoption name UCI_LimitStrength value false', `setoption name Skill Level value ${n}`];

export const OPPONENTS = [
  {
    id: 'pip', name: 'Pip', piece: 'p', rating: 800, slip: 0.3,
    style: 'Just learned the rules. Loves pushing pawns and forgets what is under attack.',
    options: skill(0), go: 'go depth 3 movetime 150',
    book: { w: ['e4 e5 h3', 'e4 c5 h3', 'd4 d5 a3'], b: ['e4 e5 Nf3 d6', 'd4 d5 c4 h6'] },
    says: {
      start: ['Hi! Pawns first, right?', 'I practised this morning.'],
      capture: ['Ooh, mine!', 'Was that free?'],
      check: ['Check! I think. Yes, check.'],
      win: ['I won? I won!'],
      loss: ['You saw that coming. I did not.'],
      draw: ['A draw counts as half a win, right?'],
    },
  },
  {
    id: 'juno', name: 'Juno', piece: 'n', rating: 1200, slip: 0.1,
    style: 'Plays gambits and attacks early. Hopes you panic.',
    options: skill(4), go: 'go depth 6 movetime 250',
    book: { w: ['e4 e5 f4 exf4 Nf3', 'e4 c5 d4 cxd4 c3', 'e4 e6 d4 d5 Nc3'], b: ['e4 e5 Nf3 Nc6 Bc4 Nf6', 'd4 e5 dxe5 Nc6'] },
    says: {
      start: ['I will give you a pawn. You will regret taking it.', 'Fast game?'],
      capture: ['Keep up.', 'Worth it.'],
      check: ['Check. Run.'],
      win: ['Told you to watch the king.'],
      loss: ['Fine. The attack looked good, though.'],
      draw: ['A draw? Boring. Again.'],
    },
  },
  {
    id: 'anselm', name: 'Anselm', piece: 'b', rating: 1600, slip: 0,
    style: 'Patient and tidy. Waits for you to overreach.',
    options: limit(1600), go: 'go movetime 450',
    book: { w: ['d4 d5 Bf4 Nf6 e3 e6 Nf3', 'd4 Nf6 Bf4 e6 e3', 'd4 Nf6 Bf4 g6 e3'], b: ['e4 c6 d4 d5 e5 Bf5', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5', 'd4 d5 c4 c6'] },
    says: {
      start: ['No hurry. Good positions take time.', 'Good day. Shall we?'],
      capture: ['A fair trade.', 'Thank you.'],
      check: ['Check, if you please.'],
      win: ['Small advantages add up.'],
      loss: ['Well played. I had no answer.'],
      draw: ['Balanced to the end.'],
    },
  },
  {
    id: 'mara', name: 'Mara', piece: 'r', rating: 2000, slip: 0,
    style: 'Trades pieces, wins one pawn, then grinds out the endgame.',
    options: limit(2000), go: 'go movetime 700',
    book: { w: ['d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5', 'd4 d5 c4 c6 Nf3 Nf6 Nc3', 'd4 Nf6 c4 e6 Nf3'], b: ['e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4', 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7'] },
    says: {
      start: ['I like endgames. We will get there.', 'Let us see your technique.'],
      capture: ['Simpler is better.', 'One less thing to worry about.'],
      check: ['Check.'],
      win: ['The endgame was already lost.'],
      loss: ['Clean. No complaints.'],
      draw: ['Neither of us slipped.'],
    },
  },
  {
    id: 'vesper', name: 'Vesper', piece: 'q', rating: 2600, slip: 0,
    style: 'Sharp openings and long calculations. Punishes one loose move.',
    options: limit(2600), go: 'go movetime 900',
    book: { w: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O', 'e4 e6 d4 d5 Nc3 Bb4 e5'], b: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6'] },
    says: {
      start: ['Choose carefully.', 'I have seen this opening before.'],
      capture: ['You left that open.', 'Expected.'],
      check: ['Check. Think it through.'],
      win: ['It was over eight moves ago.'],
      loss: ['Remarkable. Show me that again.'],
      draw: ['You held. Few do.'],
    },
  },
  {
    id: 'stockfish', name: 'Stockfish', piece: 'k', rating: 3000, slip: 0,
    style: 'The full engine, stronger than any human player. Good luck.',
    options: skill(20), go: 'go movetime 1200',
    book: { w: [], b: [] },
    says: {
      start: ['Ready.'],
      capture: ['Calculated.'],
      check: ['Check.'],
      win: ['Result as expected.'],
      loss: ['Unexpected result. Rechecking.'],
      draw: ['Evaluation: 0.00.'],
    },
  },
];

/* The next move from this opponent's opening lines, or null once out of book. */
export function bookMove(opponent, color, history, random = Math.random) {
  const options = opponent.book[color]
    .map((line) => line.split(' '))
    .filter((line) => line.length > history.length && history.every((san, i) => san === line[i]))
    .map((line) => line[history.length]);
  return options.length ? options[Math.floor(random() * options.length)] : null;
}
