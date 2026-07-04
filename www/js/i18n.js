/* ============================================================
   Çok dilli metin altyapısı — anında dil değişimi
   Varsayılan: Türkçe
   ============================================================ */

const I18N = (() => {
  const dict = {
    tr: {
      // Ana menü
      subtitle: 'Türk Daması',
      menuSingle: 'Tek Kişilik<small>Bilgisayara karşı</small>',
      menuTwo: 'İki Kişilik<small>Aynı telefonda</small>',
      menuOnline: 'Canlı Eşleşme<small>Arkadaşınla veya rastgele rakiple</small>',
      menuRank: 'Sıralama<small>Puanın ve rütben</small>',
      menuSettings: 'Ayarlar',
      soon: 'YAKINDA',

      // Canlı eşleşme
      onlineTitle: 'Canlı Eşleşme',
      yourName: 'Adın:',
      quickMatch: 'Hızlı Eşleşme<small>Rastgele rakip bul</small>',
      createRoom: 'Oda Kur<small>Kodu arkadaşına gönder</small>',
      join: 'Katıl',
      shareCode: 'Bu kodu arkadaşına gönder:',
      copy: 'Kopyala',
      copied: 'Kopyalandı ✓',
      waitingOpponent: 'Rakip bekleniyor...',
      searching: 'Rakip aranıyor...',
      connecting: 'Bağlanılıyor...',
      connErr: 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.',
      noRoom: 'Oda bulunamadı. Kodu kontrol et.',
      roomFull: 'Oda dolu.',
      noOpponent: 'Rakip bulunamadı. Oda kurup arkadaşını davet edebilirsin.',
      opponentFound: 'Rakip bulundu!',
      opponentLeft: 'Rakip oyundan ayrıldı.',
      opponentLost: 'Rakiple bağlantı koptu.',
      youWinForfeit: 'Kazandın sayılır! 🏆',
      rematchSent: 'Rövanş isteği gönderildi, rakip bekleniyor...',
      rematchAsk: 'Rakip tekrar oynamak istiyor!',
      reconnecting: 'Bağlantı yeniden kuruluyor...',
      emoteGg: 'Tebrikler! 🎉',
      emoteNice: 'İyi hamle! 👏',
      emoteGl: 'İyi şanslar! 🍀',
      emoteOops: 'Eyvah! 🙈',

      // Zorluk
      chooseDiff: 'Zorluk Seç',
      diffEasy: 'Kolay<small>Yeni başlayanlar için</small>',
      diffNormal: 'Normal<small>Dengeli rakip</small>',
      diffHard: 'Zor<small>Ustalar için</small>',
      easy: 'Kolay', normal: 'Normal', hard: 'Zor',
      yourPiece: 'Taşın:',
      white: 'Beyaz', black: 'Siyah',
      back: '← Geri',

      // Ayarlar
      settingsTitle: 'Ayarlar',
      sound: '🔊 Ses Efektleri',
      vibrate: '📳 Titreşim',
      hintsSet: '💡 Hamle İpuçları',
      themeSet: '🎨 Tahta Teması',
      themeWood: 'Ahşap', themeDark: 'Gece', themeClassic: 'Klasik',
      langSet: '🌍 Dil / Language',
      resetStats: '🗑️ İlerlemeyi Sıfırla',
      reset: 'Sıfırla',

      // Sıralama
      rankTitle: 'Sıralama',
      points: 'PUAN',
      nextRank: 'Sonraki rütbe: {rank}',
      maxRank: 'En yüksek rütbedesin! 👑',
      games: 'Oyun', wins: 'Galibiyet', losses: 'Mağlubiyet', draws: 'Berabere',
      winRate: 'Kazanma', curStreak: 'Seri', bestStreak: 'En İyi Seri',
      byDiff: 'Zorluğa Göre (G / M / B)',
      rankNames: ['Çaylak', 'Acemi', 'Kalfa', 'Usta', 'Uzman', 'Büyük Usta', 'Efsane'],
      rankHint: 'Bilgisayara karşı kazandıkça puan toplar, rütbe atlarsın. Zor seviye daha çok puan kazandırır!',

      // Oyun
      you: 'Sen',
      computer: 'Bilgisayar',
      player1: 'Oyuncu 1', player2: 'Oyuncu 2',

      // Oyun sonu
      winTitle: 'Kazandın!',
      loseTitle: 'Kaybettin',
      drawTitle: 'Berabere!',
      winSub: '{diff} seviyesinde bilgisayarı yendin. Tebrikler!',
      loseSub: 'Bir dahaki sefere! Yeme zorunluluklarına dikkat et.',
      drawSub: 'İyi mücadeleydi.',
      colorWins: '{color} Kazandı!',
      congrats: 'Tebrikler!',
      newRank: 'Yeni rütbe: {rank} {icon}',
      moves: 'hamle',
      rematch: 'Tekrar Oyna',
      mainMenu: 'Ana Menü',

      // Onay
      sure: 'Emin misin?',
      exitGame: 'Oyundan çıkılsın mı? İlerleme kaybolur.',
      restartGame: 'Oyun baştan başlasın mı?',
      resetStatsQ: 'Tüm puan ve istatistikler silinsin mi?',
      yes: 'Evet', cancel: 'Vazgeç'
    },

    en: {
      subtitle: 'Turkish Draughts',
      menuSingle: 'Single Player<small>Play vs computer</small>',
      menuTwo: 'Two Players<small>On the same phone</small>',
      menuOnline: 'Live Match<small>With a friend or random opponent</small>',
      menuRank: 'Ranking<small>Your points & rank</small>',
      menuSettings: 'Settings',
      soon: 'SOON',

      onlineTitle: 'Live Match',
      yourName: 'Your name:',
      quickMatch: 'Quick Match<small>Find a random opponent</small>',
      createRoom: 'Create Room<small>Send the code to a friend</small>',
      join: 'Join',
      shareCode: 'Send this code to your friend:',
      copy: 'Copy',
      copied: 'Copied ✓',
      waitingOpponent: 'Waiting for opponent...',
      searching: 'Searching for opponent...',
      connecting: 'Connecting...',
      connErr: 'Could not connect. Check your internet and try again.',
      noRoom: 'Room not found. Check the code.',
      roomFull: 'Room is full.',
      noOpponent: 'No opponent found. You can create a room and invite a friend.',
      opponentFound: 'Opponent found!',
      opponentLeft: 'Your opponent left the game.',
      opponentLost: 'Connection to opponent lost.',
      youWinForfeit: 'You win by forfeit! 🏆',
      rematchSent: 'Rematch request sent, waiting for opponent...',
      rematchAsk: 'Your opponent wants a rematch!',
      reconnecting: 'Reconnecting...',
      emoteGg: 'Congrats! 🎉',
      emoteNice: 'Nice move! 👏',
      emoteGl: 'Good luck! 🍀',
      emoteOops: 'Oops! 🙈',

      chooseDiff: 'Select Difficulty',
      diffEasy: 'Easy<small>For beginners</small>',
      diffNormal: 'Normal<small>Balanced opponent</small>',
      diffHard: 'Hard<small>For masters</small>',
      easy: 'Easy', normal: 'Normal', hard: 'Hard',
      yourPiece: 'Your pieces:',
      white: 'White', black: 'Black',
      back: '← Back',

      settingsTitle: 'Settings',
      sound: '🔊 Sound Effects',
      vibrate: '📳 Vibration',
      hintsSet: '💡 Move Hints',
      themeSet: '🎨 Board Theme',
      themeWood: 'Wood', themeDark: 'Night', themeClassic: 'Classic',
      langSet: '🌍 Dil / Language',
      resetStats: '🗑️ Reset Progress',
      reset: 'Reset',

      rankTitle: 'Ranking',
      points: 'POINTS',
      nextRank: 'Next rank: {rank}',
      maxRank: 'You reached the highest rank! 👑',
      games: 'Games', wins: 'Wins', losses: 'Losses', draws: 'Draws',
      winRate: 'Win Rate', curStreak: 'Streak', bestStreak: 'Best Streak',
      byDiff: 'By Difficulty (W / L / D)',
      rankNames: ['Rookie', 'Novice', 'Apprentice', 'Master', 'Expert', 'Grandmaster', 'Legend'],
      rankHint: 'Beat the computer to earn points and rank up. Hard mode earns more points!',

      you: 'You',
      computer: 'Computer',
      player1: 'Player 1', player2: 'Player 2',

      winTitle: 'You Won!',
      loseTitle: 'You Lost',
      drawTitle: 'Draw!',
      winSub: 'You beat the computer on {diff}. Congratulations!',
      loseSub: 'Better luck next time! Watch out for forced captures.',
      drawSub: 'That was a good fight.',
      colorWins: '{color} Wins!',
      congrats: 'Congratulations!',
      newRank: 'New rank: {rank} {icon}',
      moves: 'moves',
      rematch: 'Play Again',
      mainMenu: 'Main Menu',

      sure: 'Are you sure?',
      exitGame: 'Leave the game? Progress will be lost.',
      restartGame: 'Restart the game?',
      resetStatsQ: 'Delete all points and statistics?',
      yes: 'Yes', cancel: 'Cancel'
    }
  };

  let lang = 'tr';
  const listeners = [];

  function t(key, vars) {
    let s = dict[lang][key];
    if (s === undefined) s = dict.tr[key];
    if (s === undefined) return key;
    if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
    return s;
  }

  // data-i18n öznitelikli tüm öğeleri anında günceller
  function apply() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
      el.innerHTML = t(el.dataset.i18n);
    });
    document.documentElement.lang = lang;
    listeners.forEach(fn => fn(lang));
  }

  function setLang(l) {
    if (l !== 'tr' && l !== 'en') l = 'tr';
    lang = l;
    apply();
  }

  return {
    t, apply, setLang,
    getLang: () => lang,
    onChange: fn => listeners.push(fn)
  };
})();

if (typeof module !== 'undefined') module.exports = { I18N };
