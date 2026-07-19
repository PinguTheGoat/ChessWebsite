class Pawn extends Piece {
	constructor(position, name) {
		super(position, 'pawn', name)
	}

	getAllowedMoves() {
		const position = this.position;
		const direction = (this.color === 'white') ? 10 : -10;
		const allowedMoves = [position + direction];

		if ((position > 20 && position < 29) || (position > 70 && position < 79)) {
			allowedMoves.push(position + direction * 2);
		}

		const attackMoves = [position + direction - 1, position + direction + 1];
		return [attackMoves, allowedMoves];
	}

	changePosition(position, promote=false) {
		this.position = parseInt(position);
		if (promote && (position > 80 || position < 20)) game.promote(this);
	}
}