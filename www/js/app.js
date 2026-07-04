/* ============================================================
   DAMA PRO — Uygulama / Oyun Denetleyicisi
   ============================================================ */

(() => {
  const t = I18N.t;

  // ---------- Kalıcı veri ----------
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
    theme: store.get('s_theme', 'wood'),
    lang: store.get('s_lang', 'tr')
  };

  // ---------- Profil / Puan sistemi ----------
  const DEFAULT_PROFILE = () => ({
    rating: 1000,
    streak: 0,
    best: 0,
    byDiff: {
      easy:   { w: 0, l: 0, d: 0 },
      normal: { w: 0, l: 0, d: 0 },
      hard:   { w: 0, l: 0, d: 0 }
    }
  });
  let profile = store.get('profile', null);
  if (!profile || !profile.byDiff) {
    profile = DEFAULT_PROFILE();
    // Eski sürümden istatistik taşı
    const legacy = store.get('stats', null);
    if (legacy && typeof legacy.win === 'number') {
      profile.byDiff.normal.w = legacy.win;
      profile.byDiff.normal.l = legacy.lose;
      profile.byDiff.normal.d = legacy.draw;
    }
    store.set('profile', profile);
  }

  const RATING_DELTA = {
    easy:   { win: 15, lose: -20, draw: -5 },
    normal: { win: 30, lose: -12, draw: 5 },
    hard:   { win: 60, lose: -6,  draw: 15 }
  };
  const RATING_FLOOR = 800;

  const RANKS = [
    { min: 0,    icon: '🐣' },
    { min: 1050, icon: '🌱' },
    { min: 1150, icon: '🎯' },
    { min: 1300, icon: '🥉' },
    { min: 1500, icon: '🥈' },
    { min: 1750, icon: '🥇' },
    { min: 2000, icon: '👑' }
  ];

  function rankIndex(rating) {
    let idx = 0;
    for (let i = 0; i < RANKS.length; i++) if (rating >= RANKS[i].min) idx = i;
    return idx;
  }
  function rankName(idx) { return t('rankNames')[idx]; }

  function totals() {
    let w = 0, l = 0, d = 0;
    for (const k of ['easy', 'normal', 'hard']) {
      w += profile.byDiff[k].w; l += profile.byDiff[k].l; d += profile.byDiff[k].d;
    }
    return { w, l, d, games: w + l + d };
  }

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
    if (id === 'screen-rank') renderRankScreen();
    if (id === 'screen-menu') updateStatsBar();
  }

  // ---------- Oyun durumu ----------
  const G = {
    mode: 'single',
    difficulty: 'normal',
    playerColor: 'white',
    board: null,
    turn: 'white',
    quiet: 0,
    history: [],
    selected: null,
    candidates: [],
    prefix: [],
    lockedPiece: null,
    animating: false,
    over: false,
    gameId: 0,        // yarış durumu koruması: eski zamanlayıcılar geçersiz kalır
    moveCount: 0,
    startTime: 0
  };

  const boardEl = $('board');
  const piecesEl = $('pieces-layer');
  let squares = [];
  let pieceEls = new Map();

  const flipped = () => G.mode !== 'two' && G.playerColor === 'black';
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
    return squares[dispR(r) * 8 + dispC(c)];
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
    const online = G.mode === 'online';
    const humanColor = (single || online) ? G.playerColor : 'white';
    const topColor = humanColor === 'white' ? 'black' : 'white';

    if (online) {
      $('avatar-top').textContent = '🌐';
      $('name-top').textContent = (Net.opponentName() || '???') + ' · ' + t(topColor);
      $('avatar-bottom').textContent = '🙂';
      $('name-bottom').textContent = t('you') + ' · ' + t(humanColor);
    } else {
      $('avatar-top').textContent = single ? '🤖' : '🧑';
      $('name-top').textContent = single
        ? t('computer') + ' (' + t(G.difficulty) + ')'
        : t('player2') + ' · ' + t(topColor);
      $('avatar-bottom').textContent = single ? '🙂' : '🧑';
      $('name-bottom').textContent = single ? t('you') : t('player1') + ' · ' + t(humanColor);
    }

    const wCount = Rules.countPieces(G.board, 'white').total;
    const bCount = Rules.countPieces(G.board, 'black').total;
    const topCaptured = topColor === 'black' ? 16 - wCount : 16 - bCount;
    const botCaptured = topColor === 'black' ? 16 - bCount : 16 - wCount;
    const topDotCls = topColor === 'black' ? 'w' : 'b';
    const botDotCls = topColor === 'black' ? 'b' : 'w';
    $('captured-top').innerHTML = repeatDots(topCaptured, topDotCls);
    $('captured-bottom').innerHTML = repeatDots(botCaptured, botDotCls);

    const bottomColor = topColor === 'black' ? 'white' : 'black';
    $('panel-top').classList.toggle('active-turn', !G.over && G.turn === topColor);
    $('panel-bottom').classList.toggle('active-turn', !G.over && G.turn === bottomColor);

    // Çevrimiçi oyunda geri alma/yeniden yok; ifade düğmesi var
    $('btn-undo').classList.toggle('hidden', online);
    $('btn-restart').classList.toggle('hidden', online);
    $('btn-emote').classList.toggle('hidden', !online);
    $('btn-undo').disabled = G.history.length === 0 || G.animating || !isHumanTurn() || online;
  }

  function repeatDots(n, cls) {
    let s = '';
    for (let i = 0; i < n; i++) s += '<span class="cap-dot ' + cls + '"></span>';
    return s;
  }

  function updateStatsBar() {
    const tot = totals();
    const idx = rankIndex(profile.rating);
    $('stats-bar').innerHTML =
      '<span class="sb-rank">' + RANKS[idx].icon + ' ' + rankName(idx) + '</span>' +
      '<span>⭐ <b>' + profile.rating + '</b></span>' +
      '<span>🏆 <b>' + tot.w + '</b> · 💔 <b>' + tot.l + '</b> · 🤝 <b>' + tot.d + '</b></span>';
  }

  // ---------- Sıralama ekranı ----------
  function renderRankScreen() {
    const idx = rankIndex(profile.rating);
    const tot = totals();
    $('rank-icon').textContent = RANKS[idx].icon;
    $('rank-name').textContent = rankName(idx);
    $('rank-rating').textContent = profile.rating;

    const fill = $('rank-progress-fill');
    if (idx < RANKS.length - 1) {
      const lo = RANKS[idx].min, hi = RANKS[idx + 1].min;
      const pct = Math.max(0, Math.min(100, (profile.rating - lo) / (hi - lo) * 100));
      fill.style.width = pct + '%';
      $('rank-next').textContent = t('nextRank', { rank: rankName(idx + 1) + ' ' + RANKS[idx + 1].icon }) +
        ' — ' + (hi - profile.rating) + 'p';
    } else {
      fill.style.width = '100%';
      $('rank-next').textContent = t('maxRank');
    }

    const rate = tot.games > 0 ? Math.round(tot.w / tot.games * 100) : 0;
    const cells = [
      ['🎮', t('games'), tot.games],
      ['🏆', t('wins'), tot.w],
      ['💔', t('losses'), tot.l],
      ['🤝', t('draws'), tot.d],
      ['📈', t('winRate'), '%' + rate],
      ['🔥', t('curStreak'), profile.streak],
      ['⚡', t('bestStreak'), profile.best]
    ];
    $('stat-grid').innerHTML = cells.map(c =>
      '<div class="stat-cell"><div class="sc-icon">' + c[0] + '</div><div class="sc-val">' + c[2] + '</div><div class="sc-label">' + c[1] + '</div></div>'
    ).join('');

    $('diff-stats-rows').innerHTML = ['easy', 'normal', 'hard'].map(k => {
      const s = profile.byDiff[k];
      return '<div class="diff-row"><span>' + t(k) + '</span><span><b class="c-win">' + s.w + '</b> / <b class="c-lose">' + s.l + '</b> / <b class="c-draw">' + s.d + '</b></span></div>';
    }).join('');
  }

  // ---------- Oyun akışı ----------
  function newGame() {
    G.gameId++;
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
    G.moveCount = 0;
    G.startTime = Date.now();
    buildBoard();
    renderPieces();
    clearLastMove();
    updatePanels();
    highlightMoves();
    $('thinking').classList.remove('show');
    $('modal-end').classList.remove('show');
    $('emote-tray').classList.add('hidden');
    $('emote-in').classList.remove('pop');
    $('emote-out').classList.remove('pop');
    showScreen('screen-game');
    maybeAIMove();
  }

  function isHumanTurn() {
    if (G.over || G.animating) return false;
    if (G.mode === 'two') return true;
    return G.turn === G.playerColor; // single ve online: sadece kendi rengin
  }

  function onSquareTap(r, c) {
    if (!isHumanTurn()) return;
    Sound.unlock();
    const p = G.board[r * 8 + c];

    if (G.lockedPiece) { tryStep(r, c); return; }

    if (p !== EMPTY && Rules.colorOf(p) === G.turn) {
      const all = Rules.legalMoves(G.board, G.turn);
      const mine = all.filter(m => m.from[0] === r && m.from[1] === c);
      if (mine.length === 0) {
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

    const complete = G.candidates.find(m => m.path.length === G.prefix.length);
    if (complete) {
      executeMove(complete);
    } else {
      const from = step === 0 ? G.selected : G.prefix[step - 1];
      animateStep(from, [r, c], G.candidates[0].captured[step]);
      G.lockedPiece = [r, c];
      G.selected = [r, c];
      highlightMoves();
    }
  }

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
    G.history.push({ board: G.board.slice(), turn: G.turn, quiet: G.quiet, moveCount: G.moveCount });

    const stepsDone = G.lockedPiece ? G.prefix.length - 1 : 0;
    const startPos = G.lockedPiece ? G.lockedPiece : move.from;

    G.animating = true;
    G.selected = null;
    G.lockedPiece = null;
    clearHighlights();

    const myGame = G.gameId;
    let i = stepsDone;
    let cur = startPos;
    const stepDur = 300;

    function playNext() {
      if (myGame !== G.gameId) return; // oyun sıfırlandı, animasyonu bırak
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
    G.moveCount++;

    const [tr, tc] = move.path[move.path.length - 1];
    if (move.promote) {
      const el = pieceEls.get(tr + ',' + tc);
      if (el) { el.classList.add('king', 'promote-anim'); }
      Sound.promote(); vibrate([40, 60, 40]);
    }

    clearLastMove();
    sqEl(move.from[0], move.from[1]).classList.add('last-from');
    sqEl(tr, tc).classList.add('last-to');

    const mover = G.turn;
    G.turn = G.turn === 'white' ? 'black' : 'white';
    G.prefix = [];
    G.candidates = [];
    G.animating = false;

    // Kendi hamlemizi rakibe ilet
    if (G.mode === 'online' && mover === G.playerColor) {
      Net.send('move', { from: move.from, path: move.path });
    }

    const status = Rules.gameStatus(G.board, G.turn, G.quiet);
    updatePanels();

    if (status !== 'playing') { endGame(status); return; }
    highlightMoves();
    maybeAIMove();
    processPendingRemote();
  }

  function maybeAIMove() {
    if (G.over || G.mode !== 'single' || G.turn === G.playerColor) return;
    $('thinking').classList.add('show');
    const myGame = G.gameId;
    const delay = G.difficulty === 'easy' ? 550 : 400;
    setTimeout(() => {
      if (myGame !== G.gameId || G.over) return; // oyun değişti/bitti
      const move = AI.bestMove(G.board, G.turn, G.difficulty);
      $('thinking').classList.remove('show');
      if (myGame !== G.gameId || G.over) return;
      if (!move) {
        const status = Rules.gameStatus(G.board, G.turn, G.quiet);
        if (status !== 'playing') endGame(status);
        return;
      }
      executeMove(move);
    }, delay);
  }

  function fmtDuration(ms) {
    const s = Math.floor(ms / 1000);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function endGame(status) {
    G.over = true;
    updatePanels();
    const single = G.mode === 'single';
    const online = G.mode === 'online';
    let emoji, title, sub;
    let delta = 0, rankBefore = rankIndex(profile.rating);

    if (online) {
      if (status === 'draw') {
        emoji = '🤝'; title = t('drawTitle'); sub = t('drawSub');
        Sound.move();
      } else if (status === G.playerColor) {
        emoji = '🏆'; title = t('winTitle'); sub = t('congrats');
        Sound.win(); vibrate([50, 80, 50, 80, 120]);
      } else {
        emoji = '😔'; title = t('loseTitle'); sub = '';
        Sound.lose(); vibrate(150);
      }
    } else if (single) {
      const diffStats = profile.byDiff[G.difficulty];
      const deltas = RATING_DELTA[G.difficulty];
      if (status === 'draw') {
        emoji = '🤝'; title = t('drawTitle'); sub = t('drawSub');
        diffStats.d++; delta = deltas.draw;
        profile.streak = 0;
        Sound.move();
      } else if (status === G.playerColor) {
        emoji = '🏆'; title = t('winTitle');
        sub = t('winSub', { diff: t(G.difficulty) });
        diffStats.w++; delta = deltas.win;
        profile.streak++;
        if (profile.streak > profile.best) profile.best = profile.streak;
        Sound.win(); vibrate([50, 80, 50, 80, 120]);
      } else {
        emoji = '😔'; title = t('loseTitle'); sub = t('loseSub');
        diffStats.l++; delta = deltas.lose;
        profile.streak = 0;
        Sound.lose(); vibrate(150);
      }
      profile.rating = Math.max(RATING_FLOOR, profile.rating + delta);
      store.set('profile', profile);
      updateStatsBar();
    } else {
      if (status === 'draw') {
        emoji = '🤝'; title = t('drawTitle'); sub = t('drawSub');
        Sound.move();
      } else {
        emoji = '🏆';
        title = t('colorWins', { color: t(status) });
        sub = t('congrats');
        Sound.win(); vibrate([50, 80, 120]);
      }
    }

    $('end-emoji').textContent = emoji;
    $('end-title').textContent = title;
    $('end-sub').textContent = sub;
    $('end-meta').textContent = '⏱ ' + fmtDuration(Date.now() - G.startTime) + ' · ' + G.moveCount + ' ' + t('moves');

    const ratingEl = $('end-rating');
    const rankupEl = $('end-rankup');
    if (single && delta !== 0) {
      ratingEl.textContent = (delta > 0 ? '+' : '') + delta + ' ⭐';
      ratingEl.className = 'rating-delta show ' + (delta > 0 ? 'pos' : 'neg');
    } else {
      ratingEl.className = 'rating-delta';
      ratingEl.textContent = '';
    }
    const rankAfter = rankIndex(profile.rating);
    if (single && rankAfter > rankBefore) {
      rankupEl.textContent = t('newRank', { rank: rankName(rankAfter), icon: RANKS[rankAfter].icon });
      rankupEl.className = 'rank-up show';
    } else {
      rankupEl.className = 'rank-up';
      rankupEl.textContent = '';
    }

    // Çevrimiçi: oyun sonunda ifade gönderme satırı + rövanş durumu sıfırla
    $('end-emotes').classList.toggle('hidden', !online);
    $('btn-rematch').style.display = '';
    $('btn-rematch').textContent = t('rematch');
    rematch.mine = false; rematch.theirs = false;

    const myGame = G.gameId;
    setTimeout(() => {
      if (myGame !== G.gameId) return;
      $('modal-end').classList.add('show');
    }, 650);
  }

  function undo() {
    if (G.history.length === 0 || G.animating || G.over) return;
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
    G.moveCount = entry.moveCount;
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

  // ---------- Dil ----------
  function applyLangUI() {
    // Menü pill'i her zaman "diğer" dili gösterir
    $('btn-lang').textContent = I18N.getLang() === 'tr' ? 'EN' : 'TR';
    document.querySelectorAll('.lang-opt').forEach(b =>
      b.classList.toggle('selected', b.dataset.lang === I18N.getLang()));
    // Açık ekranlardaki dinamik metinleri yenile
    updateStatsBar();
    if ($('screen-rank').classList.contains('active')) renderRankScreen();
    if ($('screen-game').classList.contains('active')) updatePanels();
  }

  function setLang(l) {
    settings.lang = l;
    store.set('s_lang', l);
    I18N.setLang(l);   // data-i18n metinlerini anında değiştirir
    applyLangUI();
  }

  $('btn-lang').addEventListener('click', () => {
    Sound.select();
    setLang(I18N.getLang() === 'tr' ? 'en' : 'tr');
  });
  document.querySelectorAll('.lang-opt').forEach(b =>
    b.addEventListener('click', () => { Sound.select(); setLang(b.dataset.lang); })
  );

  // ---------- Menü olayları ----------
  $('btn-single').addEventListener('click', () => { Sound.unlock(); showScreen('screen-difficulty'); });
  $('btn-two').addEventListener('click', () => {
    Sound.unlock();
    G.mode = 'two';
    newGame();
  });
  $('btn-rank').addEventListener('click', () => { Sound.select(); showScreen('screen-rank'); });
  $('btn-online').addEventListener('click', () => { Sound.unlock(); openOnlineScreen(); });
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
  function exitToMenu() {
    G.gameId++;
    if (G.mode === 'online') Net.leaveRoom(true);
    showScreen('screen-menu');
  }
  $('btn-menu-back').addEventListener('click', () => {
    if (G.over) { exitToMenu(); return; }
    askConfirm(t('exitGame'), exitToMenu);
  });
  $('btn-restart').addEventListener('click', () => {
    if (G.over) { newGame(); return; }
    askConfirm(t('restartGame'), newGame);
  });
  $('btn-undo').addEventListener('click', undo);

  $('btn-rematch').addEventListener('click', () => {
    if (G.mode !== 'online') { newGame(); return; }
    // Rövanş: iki taraf da istemeli
    rematch.mine = true;
    Net.send('rematch');
    if (rematch.theirs) startRematch();
    else {
      $('btn-rematch').textContent = '⏳ ' + t('waitingOpponent');
      $('end-sub').textContent = t('rematchSent');
    }
  });
  $('btn-end-menu').addEventListener('click', () => {
    $('modal-end').classList.remove('show');
    if (G.mode === 'online') { exitToMenu(); return; }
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
    askConfirm(t('resetStatsQ'), () => {
      profile = DEFAULT_PROFILE();
      store.set('profile', profile);
      updateStatsBar();
    });
  });

  /* ============================================================
     CANLI EŞLEŞME
     ============================================================ */
  const rematch = { mine: false, theirs: false };
  let pendingRemoteMove = null;

  // --- Ekran durumları ---
  function onlineShowLobby() {
    $('online-lobby').classList.remove('hidden');
    $('online-waiting').classList.add('hidden');
    $('online-status').textContent = '';
    $('btn-online-back').classList.remove('hidden');
  }
  function onlineShowWaiting(withCode) {
    $('online-lobby').classList.add('hidden');
    $('online-waiting').classList.remove('hidden');
    $('room-code-box').classList.toggle('hidden', !withCode);
    $('waiting-text').textContent = withCode ? t('waitingOpponent') : t('searching');
    $('btn-online-back').classList.add('hidden');
  }

  function openOnlineScreen() {
    onlineShowLobby();
    $('inp-name').value = store.get('p_name', '');
    $('inp-code').value = '';
    showScreen('screen-online');
  }

  function saveName() {
    const n = $('inp-name').value.trim().slice(0, 12);
    store.set('p_name', n || 'Oyuncu');
  }
  $('inp-name').addEventListener('change', saveName);

  function setOnlineStatus(msg, isErr) {
    const el = $('online-status');
    el.textContent = msg;
    el.classList.toggle('err', !!isErr);
  }

  // --- Oda kur ---
  $('btn-create-room').addEventListener('click', async () => {
    Sound.select(); saveName();
    setOnlineStatus(t('connecting'));
    try {
      const code = await Net.createRoom();
      $('room-code').textContent = code;
      setOnlineStatus('');
      onlineShowWaiting(true);
    } catch (e) {
      setOnlineStatus(t('connErr'), true);
    }
  });

  // --- Koda katıl ---
  $('btn-join-room').addEventListener('click', async () => {
    Sound.select(); saveName();
    const code = $('inp-code').value.trim().toUpperCase();
    if (code.length !== 6) { Sound.error(); return; }
    setOnlineStatus(t('connecting'));
    onlineShowWaiting(false);
    try {
      await Net.joinRoom(code);
      // Oyun 'matched' olayıyla başlar
    } catch (e) {
      onlineShowLobby();
      setOnlineStatus(e.message === 'no-room' ? t('noRoom') : t('connErr'), true);
    }
  });
  $('inp-code').addEventListener('input', () => {
    $('inp-code').value = $('inp-code').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  });

  // --- Hızlı eşleşme ---
  $('btn-quick').addEventListener('click', async () => {
    Sound.select(); saveName();
    setOnlineStatus(t('connecting'));
    onlineShowWaiting(false);
    try {
      await Net.quickMatch();
      setOnlineStatus('');
    } catch (e) {
      onlineShowLobby();
      setOnlineStatus(t('connErr'), true);
    }
  });

  $('btn-cancel-wait').addEventListener('click', () => {
    Net.leaveRoom(true);
    Net.stopSeeking();
    onlineShowLobby();
  });

  // --- Kod kopyalama ---
  $('btn-copy-code').addEventListener('click', async () => {
    const code = $('room-code').textContent;
    try { await navigator.clipboard.writeText(code); }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = code; document.body.appendChild(ta);
      ta.select(); document.execCommand('copy'); ta.remove();
    }
    $('btn-copy-code').textContent = t('copied');
    setTimeout(() => { $('btn-copy-code').textContent = t('copy'); }, 1500);
  });

  // --- Net olayları ---
  Net.on('matched', ({ myColor }) => {
    Sound.promote();
    setOnlineStatus('');
    startOnlineGame(myColor);
  });

  Net.on('quickHosting', () => {
    onlineShowWaiting(false);
  });

  Net.on('seekTimeout', () => {
    if ($('screen-online').classList.contains('active')) {
      onlineShowLobby();
      setOnlineStatus(t('noOpponent'), true);
    }
  });

  Net.on('roomfull', () => {
    onlineShowLobby();
    setOnlineStatus(t('roomFull'), true);
  });

  Net.on('move', msg => {
    if (G.mode !== 'online' || G.over) return;
    pendingRemoteMove = msg;
    processPendingRemote();
  });

  function processPendingRemote() {
    if (!pendingRemoteMove || G.mode !== 'online' || G.over || G.animating) return;
    if (G.turn === G.playerColor) return; // sıra bizdeyse rakip hamlesi beklenmez
    const msg = pendingRemoteMove;
    pendingRemoteMove = null;
    const moves = Rules.legalMoves(G.board, G.turn);
    const match = moves.find(m =>
      m.from[0] === msg.from[0] && m.from[1] === msg.from[1] &&
      m.path.length === msg.path.length &&
      m.path.every((p, i) => p[0] === msg.path[i][0] && p[1] === msg.path[i][1])
    );
    if (match) { executeMove(match); }
    else { Net.send('syncreq'); } // uyuşmazlık: durum iste
  }

  Net.on('syncreq', () => {
    if (G.mode !== 'online') return;
    Net.send('state', { board: G.board, turn: G.turn, quiet: G.quiet, moveCount: G.moveCount });
  });

  Net.on('state', msg => {
    if (G.mode !== 'online' || G.over) return;
    G.board = msg.board.slice();
    G.turn = msg.turn;
    G.quiet = msg.quiet;
    G.moveCount = msg.moveCount;
    G.selected = null; G.candidates = []; G.prefix = []; G.lockedPiece = null;
    G.animating = false;
    renderPieces();
    clearLastMove();
    clearHighlights();
    updatePanels();
    highlightMoves();
    const status = Rules.gameStatus(G.board, G.turn, G.quiet);
    if (status !== 'playing') endGame(status);
  });

  Net.on('rematch', () => {
    if (G.mode !== 'online') return;
    rematch.theirs = true;
    if (rematch.mine) { startRematch(); }
    else if ($('modal-end').classList.contains('show')) {
      $('end-sub').textContent = t('rematchAsk');
      Sound.select();
    }
  });

  function startRematch() {
    rematch.mine = false; rematch.theirs = false;
    $('modal-end').classList.remove('show');
    newGame(); // renkler aynı kalır
  }

  function opponentGone(msgKey) {
    if (G.mode !== 'online') return;
    if ($('screen-game').classList.contains('active')) {
      const wasOver = G.over;
      G.over = true;
      updatePanels();
      $('end-emotes').classList.add('hidden');
      $('btn-rematch').style.display = 'none';
      $('end-emoji').textContent = wasOver ? '👋' : '🏆';
      $('end-title').textContent = wasOver ? t('opponentLeft') : t('youWinForfeit');
      $('end-sub').textContent = t(msgKey);
      $('end-meta').textContent = '';
      $('end-rating').className = 'rating-delta';
      $('end-rankup').className = 'rank-up';
      $('modal-end').classList.add('show');
      Sound.move();
    }
    Net.leaveRoom(false);
  }
  Net.on('opponentLeft', () => opponentGone('opponentLeft'));
  Net.on('opponentLost', () => opponentGone('opponentLost'));

  Net.on('status', s => {
    if (G.mode === 'online' && $('screen-game').classList.contains('active')) {
      $('thinking').classList.toggle('show', s === 'reconnecting' || s === 'offline');
    }
  });

  function startOnlineGame(myColor) {
    G.mode = 'online';
    G.playerColor = myColor;
    rematch.mine = false; rematch.theirs = false;
    pendingRemoteMove = null;
    newGame();
  }

  // --- İfadeler (emote) ---
  let lastEmoteAt = 0;
  function emoteText(k) {
    const map = { p_gg: 'emoteGg', p_nice: 'emoteNice', p_gl: 'emoteGl', p_oops: 'emoteOops' };
    return map[k] ? t(map[k]) : k;
  }

  function showEmoteBubble(el, text) {
    el.textContent = text;
    el.classList.remove('pop');
    void el.offsetWidth; // animasyonu yeniden tetikle
    el.classList.add('pop');
  }

  $('btn-emote').addEventListener('click', () => {
    $('emote-tray').classList.toggle('hidden');
  });

  function sendEmote(k) {
    const now = Date.now();
    if (now - lastEmoteAt < 1500) return; // hız sınırı
    lastEmoteAt = now;
    Net.send('emote', { k });
    showEmoteBubble($('emote-out'), emoteText(k));
    Sound.select();
  }

  document.querySelectorAll('#emote-tray .emote-btn').forEach(b =>
    b.addEventListener('click', () => {
      sendEmote(b.dataset.emote);
      $('emote-tray').classList.add('hidden');
    })
  );
  document.querySelectorAll('#end-emotes .emote-btn').forEach(b =>
    b.addEventListener('click', () => sendEmote(b.dataset.emote))
  );

  Net.on('emote', k => {
    if (G.mode !== 'online') return;
    showEmoteBubble($('emote-in'), emoteText(k));
    Sound.select();
    vibrate(20);
  });

  // Tahtaya dokununca ifade tepsisini kapat
  document.addEventListener('pointerdown', e => {
    if (!$('emote-tray').classList.contains('hidden') &&
        !e.target.closest('#emote-tray') && !e.target.closest('#btn-emote')) {
      $('emote-tray').classList.add('hidden');
    }
  });

  // ---------- Başlat ----------
  I18N.setLang(settings.lang);  // varsayılan TR; kayıtlı tercih varsa o
  applyLangUI();
  updateStatsBar();

  // Otomatik test kancası (kullanıcıya görünmez)
  window.__G = G;
})();
