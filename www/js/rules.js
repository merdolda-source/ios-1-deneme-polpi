/* ============================================================
   TÜRK DAMASI — Kurallar Motoru
   Tahta: 8x8, satır 0 üstte. Beyaz aşağıdan yukarı oynar.
   Taşlar: ileri / sola / sağa gider (geri gidemez).
   Dama (vezir): kale gibi 4 yönde istediği kadar gider.
   Yeme zorunludur; en çok taş yiyen dizi oynanmak zorundadır.
   Yenen taşlar anında tahtadan kalkar.
   ============================================================ */

const EMPTY = 0;
const W_MAN = 1, W_KING = 2, B_MAN = 3, B_KING = 4;

const Rules = (() => {

  function initialBoard() {
    const b = new Array(64).fill(EMPTY);
    for (let c = 0; c < 8; c++) {
      b[1 * 8 + c] = B_MAN;
      b[2 * 8 + c] = B_MAN;
      b[5 * 8 + c] = W_MAN;
      b[6 * 8 + c] = W_MAN;
    }
    return b;
  }

  const isWhite = p => p === W_MAN || p === W_KING;
  const isBlack = p => p === B_MAN || p === B_KING;
  const isKing  = p => p === W_KING || p === B_KING;
  const colorOf = p => p === EMPTY ? null : (isWhite(p) ? 'white' : 'black');
  const inside  = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

  // Normal taşın gidebileceği yönler (geri yok)
  function manDirs(color) {
    return color === 'white'
      ? [[-1, 0], [0, -1], [0, 1]]
      : [[1, 0], [0, -1], [0, 1]];
  }
  const KING_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  function backRow(color) { return color === 'white' ? 0 : 7; }

  // --- Yeme dizileri (DFS, taşlar anında kaldırılır) ---

  function manCaptures(board, r, c, color, results, path, captured) {
    let extended = false;
    for (const [dr, dc] of manDirs(color)) {
      const mr = r + dr, mc = c + dc;        // yenecek taş
      const tr = r + 2 * dr, tc = c + 2 * dc; // iniş karesi
      if (!inside(tr, tc)) continue;
      const mid = board[mr * 8 + mc];
      if (mid === EMPTY || colorOf(mid) === color) continue;
      if (board[tr * 8 + tc] !== EMPTY) continue;

      const midIdx = mr * 8 + mc;
      const savedMid = board[midIdx];
      board[midIdx] = EMPTY;                 // anında kaldır
      path.push([tr, tc]);
      captured.push(midIdx);
      extended = true;

      if (tr === backRow(color)) {
        // Son sıraya ulaştı → dama olur, zincir dama olarak sürer
        // (son sıçrama yönü aktarılır: 180° geri dönüş yasak)
        kingCaptures(board, tr, tc, color, results, path, captured, true, [dr, dc]);
      } else {
        manCaptures(board, tr, tc, color, results, path, captured);
      }

      path.pop();
      captured.pop();
      board[midIdx] = savedMid;
    }
    if (!extended && captured.length > 0) {
      results.push({ path: path.slice(), captured: captured.slice() });
    }
  }

  function kingCaptures(board, r, c, color, results, path, captured, promotedMidChain, lastDir) {
    let extended = false;
    for (const [dr, dc] of KING_DIRS) {
      // 180° geri dönüş yasak: bir önceki sıçramanın tersi yönde yeme yapılamaz
      if (lastDir && dr === -lastDir[0] && dc === -lastDir[1]) continue;
      // Yenecek taşı bul: boş kareler, sonra tek düşman taşı
      let mr = r + dr, mc = c + dc;
      while (inside(mr, mc) && board[mr * 8 + mc] === EMPTY) { mr += dr; mc += dc; }
      if (!inside(mr, mc)) continue;
      const mid = board[mr * 8 + mc];
      if (colorOf(mid) === color) continue;

      const midIdx = mr * 8 + mc;
      // Taşın arkasındaki boş karelere inilebilir
      let tr = mr + dr, tc = mc + dc;
      const savedMid = board[midIdx];
      while (inside(tr, tc) && board[tr * 8 + tc] === EMPTY) {
        board[midIdx] = EMPTY;
        path.push([tr, tc]);
        captured.push(midIdx);
        extended = true;

        kingCaptures(board, tr, tc, color, results, path, captured, promotedMidChain, [dr, dc]);

        path.pop();
        captured.pop();
        board[midIdx] = savedMid;
        tr += dr; tc += dc;
      }
    }
    if (!extended && captured.length > 0) {
      results.push({ path: path.slice(), captured: captured.slice(), promoted: !!promotedMidChain });
    }
  }

  // Bir taş için tüm yeme dizileri
  function captureSequences(board, r, c) {
    const p = board[r * 8 + c];
    if (p === EMPTY) return [];
    const color = colorOf(p);
    const results = [];
    const idx = r * 8 + c;
    const saved = board[idx];
    board[idx] = EMPTY; // taş hareket halinde; kendi eski karesi boş sayılır
    if (isKing(p)) kingCaptures(board, r, c, color, results, [], [], false);
    else manCaptures(board, r, c, color, results, [], []);
    board[idx] = saved;
    return results.map(seq => ({
      from: [r, c],
      path: seq.path,
      captured: seq.captured,
      promote: isKing(p) ? false : (seq.promoted || seq.path[seq.path.length - 1][0] === backRow(color))
    }));
  }

  // Normal (yemesiz) hamleler
  function quietMoves(board, r, c) {
    const p = board[r * 8 + c];
    if (p === EMPTY) return [];
    const color = colorOf(p);
    const moves = [];
    if (isKing(p)) {
      for (const [dr, dc] of KING_DIRS) {
        let tr = r + dr, tc = c + dc;
        while (inside(tr, tc) && board[tr * 8 + tc] === EMPTY) {
          moves.push({ from: [r, c], path: [[tr, tc]], captured: [], promote: false });
          tr += dr; tc += dc;
        }
      }
    } else {
      for (const [dr, dc] of manDirs(color)) {
        const tr = r + dr, tc = c + dc;
        if (inside(tr, tc) && board[tr * 8 + tc] === EMPTY) {
          moves.push({ from: [r, c], path: [[tr, tc]], captured: [], promote: tr === backRow(color) });
        }
      }
    }
    return moves;
  }

  // Bir rengin oynayabileceği tüm hamleler (zorunlu yeme + azami yeme kuralı)
  function legalMoves(board, color) {
    let captures = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const p = board[r * 8 + c];
      if (p !== EMPTY && colorOf(p) === color) {
        captures = captures.concat(captureSequences(board, r, c));
      }
    }
    if (captures.length > 0) {
      const max = Math.max(...captures.map(m => m.captured.length));
      return captures.filter(m => m.captured.length === max);
    }
    let moves = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const p = board[r * 8 + c];
      if (p !== EMPTY && colorOf(p) === color) {
        moves = moves.concat(quietMoves(board, r, c));
      }
    }
    return moves;
  }

  // Hamleyi uygula (yeni tahta döndürür)
  function applyMove(board, move) {
    const b = board.slice();
    const [fr, fc] = move.from;
    let p = b[fr * 8 + fc];
    b[fr * 8 + fc] = EMPTY;
    for (const idx of move.captured) b[idx] = EMPTY;
    const [tr, tc] = move.path[move.path.length - 1];
    if (move.promote && !isKing(p)) p = (colorOf(p) === 'white') ? W_KING : B_KING;
    b[tr * 8 + tc] = p;
    return b;
  }

  function countPieces(board, color) {
    let men = 0, kings = 0;
    for (let i = 0; i < 64; i++) {
      const p = board[i];
      if (p === EMPTY || colorOf(p) !== color) continue;
      if (isKing(p)) kings++; else men++;
    }
    return { men, kings, total: men + kings };
  }

  // Oyun durumu: 'playing' | 'white' kazandı | 'black' kazandı | 'draw'
  function gameStatus(board, turnColor, quietMoveCount) {
    const w = countPieces(board, 'white');
    const b = countPieces(board, 'black');
    if (w.total === 0) return 'black';
    if (b.total === 0) return 'white';
    // Tek dama vs tek dama = berabere
    if (w.total === 1 && b.total === 1 && w.kings === 1 && b.kings === 1) return 'draw';
    // 40 hamle boyunca yeme/terfi yoksa berabere
    if (quietMoveCount >= 80) return 'draw';
    if (legalMoves(board, turnColor).length === 0) {
      return turnColor === 'white' ? 'black' : 'white';
    }
    return 'playing';
  }

  return {
    EMPTY, W_MAN, W_KING, B_MAN, B_KING,
    initialBoard, legalMoves, applyMove, gameStatus,
    countPieces, colorOf, isKing, isWhite, isBlack
  };
})();

if (typeof module !== 'undefined') module.exports = { Rules, EMPTY, W_MAN, W_KING, B_MAN, B_KING };
