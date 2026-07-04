/* ============================================================
   Yapay Zeka — minimax + alpha-beta budama
   Kolay:  derinlik 1, rastgelelik yüksek
   Normal: derinlik 3, hafif rastgelelik
   Zor:    derinlik 5, tam güç
   ============================================================ */

const AI = (() => {

  const MAN_VAL = 100, KING_VAL = 320;

  // Beyaz açısından değerlendirme
  function evaluate(board) {
    let score = 0;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const p = board[r * 8 + c];
      if (p === EMPTY) continue;
      const centerBonus = (c >= 2 && c <= 5) ? 4 : 0;
      switch (p) {
        case W_MAN:
          score += MAN_VAL + (6 - r) * 6 + centerBonus; // ilerleme bonusu
          break;
        case W_KING:
          score += KING_VAL + centerBonus;
          break;
        case B_MAN:
          score -= MAN_VAL + (r - 1) * 6 + centerBonus;
          break;
        case B_KING:
          score -= KING_VAL + centerBonus;
          break;
      }
    }
    return score;
  }

  function minimax(board, depth, alpha, beta, color) {
    const moves = Rules.legalMoves(board, color);
    if (moves.length === 0) {
      // Hamlesi olmayan kaybeder
      return color === 'white' ? -100000 + depth : 100000 - depth;
    }
    if (depth <= 0) {
      // Yeme dizisi varsa bir seviye daha in (sessizlik araması)
      if (moves[0].captured.length === 0) return evaluate(board);
    }

    // Hamle sıralama: çok yiyen önce (budamayı hızlandırır)
    if (moves.length > 1 && moves[0].captured.length > 0) {
      moves.sort((a, b) => b.captured.length - a.captured.length);
    }

    if (color === 'white') {
      let best = -Infinity;
      for (const m of moves) {
        const nb = Rules.applyMove(board, m);
        const nd = (depth <= 0) ? -1 : depth - 1; // sessizlik aramasında tek seviye
        const v = (depth <= 0 && nd < 0)
          ? evaluate(nb)
          : minimax(nb, nd, alpha, beta, 'black');
        if (v > best) best = v;
        if (best > alpha) alpha = best;
        if (alpha >= beta) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const m of moves) {
        const nb = Rules.applyMove(board, m);
        const nd = (depth <= 0) ? -1 : depth - 1;
        const v = (depth <= 0 && nd < 0)
          ? evaluate(nb)
          : minimax(nb, nd, alpha, beta, 'white');
        if (v < best) best = v;
        if (best < beta) beta = best;
        if (alpha >= beta) break;
      }
      return best;
    }
  }

  const DIFFICULTY = {
    easy:   { depth: 1, noise: 60 },
    normal: { depth: 3, noise: 8 },
    hard:   { depth: 5, noise: 0 }
  };

  function bestMove(board, color, difficulty) {
    const cfg = DIFFICULTY[difficulty] || DIFFICULTY.normal;
    const moves = Rules.legalMoves(board, color);
    if (moves.length === 0) return null;
    if (moves.length === 1) return moves[0];

    const scored = moves.map(m => {
      const nb = Rules.applyMove(board, m);
      const opp = color === 'white' ? 'black' : 'white';
      let v = minimax(nb, cfg.depth - 1, -Infinity, Infinity, opp);
      if (cfg.noise > 0) v += (Math.random() * 2 - 1) * cfg.noise;
      return { move: m, value: v };
    });

    scored.sort((a, b) => color === 'white' ? b.value - a.value : a.value - b.value);
    return scored[0].move;
  }

  return { bestMove };
})();

if (typeof module !== 'undefined') module.exports = { AI };
