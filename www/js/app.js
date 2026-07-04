/* ============================================================
   DAMA — Uygulama / Oyun Denetleyicisi
   ============================================================ */

(() => {
  // ---------- Ayarlar & istatistik ----------
  const store = {
    get(k, d) {
      try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); }
      catch (e) { return d; }
    },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  const settings = {
    sound: store.get('s_sound', true),
    vibrate: store.get('s_vibrate', true),
    hints: store.get('s_hints', true),
    theme: store.get('s_theme', 'wood')
  };
  let stats = store.get('stats', { win: 0, lose: 0, draw: 0 });

  Sound.setEnabled(settings.sound);
  document.documentElement.dataset.theme = settings.theme;

  function vibrate(ms) {
    if (settings.vibrate && navigator.vibrate) navigator.vibrate(ms);
  }

  // ---------- Ekran yönetimi ----------
  const $ = id => document.getElementById(id);
  function showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    $(id).classList.add('active');
  }

  // ---------- Oyun durumu ----------
  const G = {
    mode: 'single',        // 'single' | 'two'
    difficulty: 'normal',
    playerColor: 'white',  // tek kişilikte insanın rengi
    board: null,
    turn: 'white',
    quiet: 0,              // yeme/terfisiz yarım hamle sayısı
    history: [],
    selected: null,        // [r,c]
    candidates: [],        // seçili taşın legal hamleleri (prefikse göre süzülür)
    prefix: [],            // çok adımlı yemede oynanmış adımlar
    lockedPiece: null,     // zincir sırasında kilitli taş
    animating: false,
    over: false
  };

  const boardEl = $('board');
  const piecesEl = $('pieces-layer');
  let squares = [];
  let pieceEls = new Map(); // "r,c" -> element

  const flipped = () => G.mode === 'single' && G.playerColor === 'black';
  const dispR = r => flipped() ? 7 - r : r;
  const dispC = c => flipped() ? 7 - c : c;

  // ---------- Tahta kurulumu ----------
  function buildBoard() {
    boardEl.innerHTML = '';
    squares = [];
    for (let dr = 0; dr < 8; dr++) {
      for (let dc = 0; dc < 8; dc++) {
        const sq = document.createElement('div');
        sq.className = 'sq ' + ((dr + dc) % 2 === 0 ? 'light' : 'dark');
        const r = flipped() ? 7 - dr : dr;
        const c = flipped() ? 7 - dc : dc;
        sq.dataset.r = r; sq.dataset.c = c;
        sq.addEventListener('pointerdown', () => onSquareTap(r, c));
        boardEl.appendChild(sq);
        squares.push(sq);
      }
    }
  }

  function sqEl(r, c) {
    const dr = dispR(r), dc = dispC(c);
    return squares[dr * 8 + dc];
  }

  function renderPieces() {
    piecesEl.innerHTML = '';
    pieceEls = new Map();
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const p = G.board[r * 8 + c];
      if (p === EMPTY) continue;
      addPieceEl(r, c, p, true);
    }
  }

  function addPieceEl(r, c, p, spawn) {
    const el = document.createElement('div');
    el.className = 'piece ' + (Rules.isWhite(p) ? 'white' : 'black') + (Rules.isKing(p) ? ' king' : '') + (spawn ? ' spawn' : '');
    el.style.left = (dispC(c) * 12.5) + '%';
    el.style.top = (dispR(r) * 12.5) + '%';
    const inner = document.createElement('div');
    inner.className = 'piece-inner';
    el.appendChild(inner);
    piecesEl.appendChild(el);
    pieceEls.set(r + ',' + c, el);
    return el;
  }

  function movePieceEl(fromKey, r, c) {
    const el = pieceEls.get(fromKey);
    if (!el) return null;
    pieceEls.delete(fromKey);
    pieceEls.set(r + ',' + c, el);
    el.style.left = (dispC(c) * 12.5) + '%';
    el.style.top = (dispR(r) * 12.5) + '%';
    return el;
  }

  // ---------- Vurgular ----------
  function clearHighlights() {
    squares.forEach(s => s.classList.remove('hint', 'hint-capture', 'must-move'));
    pieceEls.forEach(el => el.classList.remove('selected'));
  }
  function clearLastMove() {
    squares.forEach(s => s.classList.remove('last-from', 'last-to'));
  }

  function highlightMoves() {
    clearHighlights();
    if (!G.selected) {
      // Yeme zorunluysa oynayabilecek taşları işaretle
      if (settings.hints && isHumanTurn() && !G.over) {
        const moves = Rules.legalMoves(G.board, G.turn);
        if (moves.length && moves[0].captured.length > 0) {
          const set = new Set(moves.map(m => m.from.join(',')));
          set.forEach(k => {
            const [r, c] = k.split(',').map(Number);
            sqEl(r, c).classList.add('must-move');
          });
        }
      }
      return;
    }
    const [sr, sc] = G.selected;
    const pel = pieceEls.get(sr + ',' + sc);
    if (pel) pel.classList.add('selected');
    if (!settings.hints && G.prefix.length === 0) return;
    // Adaylardaki bir sonraki adımları göster
    const step = G.prefix.length;
    for (const m of G.candidates) {
      if (m.path.length <= step) continue;
      const [tr, tc] = m.path[step];
      sqEl(tr, tc).classList.add(m.captured.length > 0 ? 'hint-capture' : 'hint');
    }
  }

  // ---------- Panel / durum ----------
  function updatePanels() {
    const single = G.mode === 'single';
    const humanColor = single ? G.playerColor : 'white';
    const topColor = humanColor === 'white' ? 'black' : 'white';

    $('avatar-top').textContent = single ? '🤖' : '🧑';
    $('name-top').textContent = single
      ? 'Bilgisayar (' + diffName(G.difficulty) + ')'
      : 'Oyuncu 2 · ' + colorName(topColor);
    $('avatar-bottom').textContent = single ? '🙂' : '🧑';
    $('name-bottom').textContent = single ? 'Sen' : 'Oyuncu 1 · ' + colorName(humanColor);

    // Yenen taşlar
    const wCount = Rules.countPieces(G.board, 'white').total;
    const bCount = Rules.countPieces(G.board, 'black').total;
    const topCaptured = topColor === 'black' ? 16 - wCount : 16 - bCount;
    const botCaptured = topColor === 'black' ? 16 - bCount : 16 - wCount;
    const topDotCls = topColor === 'black' ? 'w' : 'b';
    const botDotCls = topColor === 'black' ? 'b' : 'w';
    $('captured-top').innerHTML = repeatDots(topCaptured, topDotCls);
    $('captured-bottom').innerHTML = repeatDots(botCaptured, botDotCls);

    // Sıra göstergesi
    const bottomColor = topColor === 'black' ? 'white' : 'black';
    $('panel-top').classList.toggle('active-turn', !G.over && G.turn === topColor);
    $('panel-bottom').classList.toggle('active-turn', !G.over && G.turn === bottomColor);

    $('btn-undo').disabled = G.history.length === 0 || G.animating || !isHumanTurn();
  }

  function repeatDots(n, cls) {
    let s = '';
    for (let i = 0; i < n; i++) s += '<span class="cap-dot ' + cls + '"></span>';
    return s;
  }
  function diffName(d) { return d === 'easy' ? 'Kolay' : d === 'hard' ? 'Zor' : 'Normal'; }
  function colorName(c) { return c === 'white' ? 'Beyaz' : 'Siyah'; }

  function updateStatsBar() {
    $('stats-bar').innerHTML =
      '🏆 Galibiyet: <b>' + stats.win + '</b>&nbsp;&nbsp; 💔 Mağlubiyet: <b>' + stats.lose + '</b>&nbsp;&nbsp; 🤝 Berabere: <b>' + stats.draw + '</b>';
  }

  // ---------- Oyun akışı ----------
  function newGame() {
    G.board = Rules.initialBoard();
    G.turn = 'white';
    G.quiet = 0;
    G.history = [];
    G.selected = null;
    G.candidates = [];
    G.prefix = [];
    G.lockedPiece = null;
    G.animating = false;
    G.over = false;
    buildBoard();
    renderPieces();
    clearLastMove();
    updatePanels();
    highlightMoves();
    $('modal-end').classList.remove('show');
    showScreen('screen-game');
    maybeAIMove();
  }

  function isHumanTurn() {
    if (G.over || G.animating) return false;
    if (G.mode === 'two') return true;
    return G.turn === G.playerColor;
  }

  function onSquareTap(r, c) {
    if (!isHumanTurn()) return;
    Sound.unlock();
    const p = G.board[r * 8 + c];

    // Zincir devam ediyorsa sadece devam kareleri geçerli
    if (G.lockedPiece) { tryStep(r, c); return; }

    if (p !== EMPTY && Rules.colorOf(p) === G.turn) {
      // Taş seç
      const all = Rules.legalMoves(G.board, G.turn);
      const mine = all.filter(m => m.from[0] === r && m.from[1] === c);
      if (mine.length === 0) {
        // Bu taş oynayamaz (muhtemelen yeme zorunluluğu başka taşta)
        Sound.error(); vibrate(60);
        G.selected = null; G.candidates = []; G.prefix = [];
        highlightMoves();
        return;
      }
      G.selected = [r, c];
      G.candidates = mine;
      G.prefix = [];
      Sound.select();
      highlightMoves();
      return;
    }

    if (G.selected) tryStep(r, c);
  }

  function tryStep(r, c) {
    const step = G.prefix.length;
    const matching = G.candidates.filter(m =>
      m.path.length > step && m.path[step][0] === r && m.path[step][1] === c
    );
    if (matching.length === 0) {
      if (!G.lockedPiece) {
        G.selected = null; G.candidates = []; G.prefix = [];
        highlightMoves();
      } else { Sound.error(); }
      return;
    }

    G.prefix.push([r, c]);
    G.candidates = matching;

    // Prefiks tam bir hamleyi tamamlıyor mu?
    const complete = G.candidates.find(m => m.path.length === G.prefix.length);
    if (complete) {
      executeMove(complete);
    } else {
      // Zincir sürüyor: tek adımı animasyonla oynat, taşı kilitle
      const from = step === 0 ? G.selected : G.prefix[step - 1];
      animateStep(from, [r, c], G.candidates[0].captured[step]);
      G.lockedPiece = [r, c];
      G.selected = [r, c];
      highlightMoves();
    }
  }

  // Tek zincir adımının görsel animasyonu (tahta verisi hamle sonunda güncellenir)
  function animateStep(from, to, capturedIdx) {
    const el = movePieceEl(from[0] + ',' + from[1], to[0], to[1]);
    if (el) el.classList.add('moving');
    if (capturedIdx !== undefined) removeCapturedEl(capturedIdx);
    Sound.capture();
    vibrate(30);
  }

  function removeCapturedEl(idx) {
    const r = Math.floor(idx / 8), c = idx % 8;
    const el = pieceEls.get(r + ',' + c);
    if (el) {
      pieceEls.delete(r + ',' + c);
      el.classList.add('captured-anim');
      setTimeout(() => el.remove(), 340);
    }
  }

  function executeMove(move) {
    // Geri al için kaydet
    G.history.push({ board: G.board.slice(), turn: G.turn, quiet: G.quiet });

    const stepsDone = G.lockedPiece ? G.prefix.length - 1 : 0;
    const startPos = G.lockedPiece ? G.lockedPiece : move.from;

    G.animating = true;
    G.selected = null;
    G.lockedPiece = null;
    clearHighlights();

    // Kalan adımları sırayla animasyonla oynat
    let i = stepsDone;
    let cur = startPos;
    const stepDur = 300;

    function playNext() {
      if (i >= move.path.length) { finishMove(move); return; }
      const to = move.path[i];
      const el = movePieceEl(cur[0] + ',' + cur[1], to[0], to[1]);
      if (el) el.classList.add('moving');
      if (move.captured[i] !== undefined) {
        removeCapturedEl(move.captured[i]);
        Sound.capture(); vibrate(30);
      } else {
        Sound.move(); vibrate(15);
      }
      cur = to; i++;
      setTimeout(playNext, stepDur);
    }
    playNext();
  }

  function finishMove(move) {
    const wasCapture = move.captured.length > 0;
    G.board = Rules.applyMove(G.board, move);
    G.quiet = (wasCapture || move.promote) ? 0 : G.quiet + 1;

    const [tr, tc] = move.path[move.path.length - 1];
    // Terfi animasyonu
    if (move.promote) {
      const el = pieceEls.get(tr + ',' + tc);
      if (el) { el.classList.add('king', 'promote-anim'); }
      Sound.promote(); vibrate([40, 60, 40]);
    }

    // Son hamle vurgusu
    clearLastMove();
    sqEl(move.from[0], move.from[1]).classList.add('last-from');
    sqEl(tr, tc).classList.add('last-to');

    const mover = G.turn;
    G.turn = G.turn === 'white' ? 'black' : 'white';
    G.prefix = [];
    G.candidates = [];
    G.animating = false;

    const status = Rules.gameStatus(G.board, G.turn, G.quiet);
    updatePanels();

    if (status !== 'playing') { endGame(status); return; }
    highlightMoves();
    maybeAIMove();
  }

  function maybeAIMove() {
    if (G.over || G.mode !== 'single' || G.turn === G.playerColor) return;
    $('thinking').classList.add('show');
    const delay = G.difficulty === 'easy' ? 550 : 400;
    setTimeout(() => {
      const move = AI.bestMove(G.board, G.turn, G.difficulty);
      $('thinking').classList.remove('show');
      if (!move) {
        const status = Rules.gameStatus(G.board, G.turn, G.quiet);
        if (status !== 'playing') endGame(status);
        return;
      }
      executeMove(move);
    }, delay);
  }

  function endGame(status) {
    G.over = true;
    updatePanels();
    const modal = $('modal-end');
    const single = G.mode === 'single';
    let emoji, title, sub;

    if (status === 'draw') {
      emoji = '🤝'; title = 'Berabere!'; sub = 'İyi mücadeleydi.';
      if (single) { stats.draw++; }
      Sound.move();
    } else if (single) {
      const won = status === G.playerColor;
      if (won) {
        emoji = '🏆'; title = 'Kazandın!';
        sub = diffName(G.difficulty) + ' seviyesinde bilgisayarı yendin. Tebrikler!';
        stats.win++; Sound.win(); vibrate([50, 80, 50, 80, 120]);
      } else {
        emoji = '😔'; title = 'Kaybettin';
        sub = 'Bir dahaki sefere! Yeme zorunluluklarına dikkat et.';
        stats.lose++; Sound.lose(); vibrate(150);
      }
    } else {
      emoji = '🏆';
      title = (status === 'white' ? 'Beyaz' : 'Siyah') + ' Kazandı!';
      sub = 'Tebrikler!';
      Sound.win(); vibrate([50, 80, 120]);
    }
    if (single) { store.set('stats', stats); updateStatsBar(); }

    $('end-emoji').textContent = emoji;
    $('end-title').textContent = title;
    $('end-sub').textContent = sub;
    setTimeout(() => modal.classList.add('show'), 650);
  }

  function undo() {
    if (G.history.length === 0 || G.animating || G.over) return;
    // Tek kişilikte insan sırasına dönene kadar geri sar
    let entry = G.history.pop();
    if (G.mode === 'single') {
      while (entry.turn !== G.playerColor && G.history.length > 0) {
        entry = G.history.pop();
      }
      if (entry.turn !== G.playerColor) { G.history.push(entry); return; }
    }
    G.board = entry.board;
    G.turn = entry.turn;
    G.quiet = entry.quiet;
    G.selected = null; G.candidates = []; G.prefix = []; G.lockedPiece = null;
    renderPieces();
    clearLastMove();
    clearHighlights();
    updatePanels();
    highlightMoves();
    Sound.select();
  }

  // ---------- Onay modali ----------
  let confirmCb = null;
  function askConfirm(text, cb) {
    $('confirm-text').textContent = text;
    confirmCb = cb;
    $('modal-confirm').classList.add('show');
  }
  $('btn-confirm-yes').addEventListener('click', () => {
    $('modal-confirm').classList.remove('show');
    if (confirmCb) confirmCb();
  });
  $('btn-confirm-no').addEventListener('click', () => $('modal-confirm').classList.remove('show'));

  // ---------- Menü olayları ----------
  $('btn-single').addEventListener('click', () => { Sound.unlock(); showScreen('screen-difficulty'); });
  $('btn-two').addEventListener('click', () => {
    Sound.unlock();
    G.mode = 'two';
    newGame();
  });
  $('btn-online').addEventListener('click', () => {
    Sound.error();
  });
  $('btn-settings').addEventListener('click', () => showScreen('screen-settings'));

  document.querySelectorAll('.btn-back').forEach(b =>
    b.addEventListener('click', () => showScreen(b.dataset.back))
  );

  document.querySelectorAll('.btn-diff').forEach(b =>
    b.addEventListener('click', () => {
      G.mode = 'single';
      G.difficulty = b.dataset.diff;
      newGame();
    })
  );

  document.querySelectorAll('.color-opt').forEach(b =>
    b.addEventListener('click', () => {
      document.querySelectorAll('.color-opt').forEach(x => x.classList.remove('selected'));
      b.classList.add('selected');
      G.playerColor = b.dataset.color;
    })
  );

  // ---------- Oyun kontrolleri ----------
  $('btn-menu-back').addEventListener('click', () => {
    if (G.over) { showScreen('screen-menu'); return; }
    askConfirm('Oyundan çıkılsın mı? İlerleme kaybolur.', () => showScreen('screen-menu'));
  });
  $('btn-restart').addEventListener('click', () => {
    if (G.over) { newGame(); return; }
    askConfirm('Oyun baştan başlasın mı?', newGame);
  });
  $('btn-undo').addEventListener('click', undo);

  $('btn-rematch').addEventListener('click', newGame);
  $('btn-end-menu').addEventListener('click', () => {
    $('modal-end').classList.remove('show');
    showScreen('screen-menu');
  });

  // ---------- Ayar olayları ----------
  function bindToggle(id, key, extra) {
    const el = $(id);
    el.classList.toggle('on', settings[key]);
    el.addEventListener('click', () => {
      settings[key] = !settings[key];
      el.classList.toggle('on', settings[key]);
      store.set('s_' + key, settings[key]);
      if (extra) extra(settings[key]);
      Sound.select();
    });
  }
  bindToggle('tog-sound', 'sound', v => Sound.setEnabled(v));
  bindToggle('tog-vibrate', 'vibrate');
  bindToggle('tog-hints', 'hints');

  document.querySelectorAll('.theme-opt').forEach(b => {
    b.classList.toggle('selected', b.dataset.theme === settings.theme);
    b.addEventListener('click', () => {
      settings.theme = b.dataset.theme;
      document.documentElement.dataset.theme = settings.theme;
      store.set('s_theme', settings.theme);
      document.querySelectorAll('.theme-opt').forEach(x =>
        x.classList.toggle('selected', x.dataset.theme === settings.theme));
      Sound.select();
    });
  });

  $('btn-reset-stats').addEventListener('click', () => {
    askConfirm('Tüm istatistikler silinsin mi?', () => {
      stats = { win: 0, lose: 0, draw: 0 };
      store.set('stats', stats);
      updateStatsBar();
    });
  });

  // Android geri tuşu (Capacitor)
  document.addEventListener('backbutton', () => {
    const game = $('screen-game').classList.contains('active');
    if (game) $('btn-menu-back').click();
  });

  // ---------- Başlat ----------
  updateStatsBar();
})();
