/* ============================================================
   Canlı Eşleşme — MQTT (WebSocket) üzerinden gerçek zamanlı oyun
   Oda kodu tabanlı; ücretsiz genel brokerlar + yedekler.
   ============================================================ */

const Net = (() => {
  const DEFAULT_BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081'
  ];
  const PREFIX = 'damapro/v2/';
  const LOBBY = PREFIX + 'lobby';
  const HB_INTERVAL = 4000;
  const HB_TIMEOUT = 15000;

  let client = null;
  let myId = null;
  let room = null;        // oda kodu
  let topic = null;
  let isHost = false;
  let connected = false;
  let opponent = null;    // { id, name }
  let hbTimer = null;
  let hbWatch = null;
  let lastHb = 0;
  let seeking = false;
  let seekTimer = null;

  const handlers = {};    // olay -> fn
  function emit(ev, data) { if (handlers[ev]) handlers[ev](data); }

  function randId() { return Math.random().toString(36).slice(2, 10); }
  function randCode() {
    const chars = 'ABCDEFGHJKLMNPRSTUVYZ23456789'; // karışan karakterler yok
    let s = '';
    for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  function brokers() {
    try {
      const o = JSON.parse(localStorage.getItem('net_brokers'));
      if (Array.isArray(o) && o.length) return o;
    } catch (e) {}
    return DEFAULT_BROKERS;
  }

  // Sırayla broker dene; ilk bağlanana tutun
  function connect() {
    return new Promise((resolve, reject) => {
      if (connected && client) { resolve(); return; }
      myId = randId();
      const list = brokers();
      let i = 0;

      function tryNext() {
        if (i >= list.length) { reject(new Error('no-broker')); return; }
        const url = list[i++];
        const c = mqtt.connect(url, {
          connectTimeout: 6000,
          reconnectPeriod: 2000,
          keepalive: 30,
          clientId: 'dama_' + myId
        });
        let settled = false;
        const giveUp = setTimeout(() => {
          if (!settled) { settled = true; c.end(true); tryNext(); }
        }, 7000);

        c.on('connect', () => {
          if (settled) { return; }
          settled = true;
          clearTimeout(giveUp);
          client = c;
          connected = true;
          bindClient();
          emit('status', 'connected');
          resolve();
        });
        c.on('error', () => {
          if (!settled) { settled = true; clearTimeout(giveUp); c.end(true); tryNext(); }
        });
      }
      tryNext();
    });
  }

  function bindClient() {
    client.on('message', (tpc, payload) => {
      let msg;
      try { msg = JSON.parse(payload.toString()); } catch (e) { return; }
      if (!msg || msg.id === myId) return; // kendi mesajımız

      if (tpc === LOBBY) { onLobby(msg); return; }
      if (tpc !== topic) return;

      switch (msg.type) {
        case 'join':
          if (isHost && !opponent) {
            opponent = { id: msg.id, name: msg.name || '???' };
            send('welcome', { name: myName(), to: msg.id });
            startHeartbeat();
            emit('matched', { opponentName: opponent.name, myColor: 'white' });
          } else if (isHost) {
            send('full', { to: msg.id });
          }
          break;
        case 'welcome':
          if (!isHost && msg.to === myId && !opponent) {
            opponent = { id: msg.id, name: msg.name || '???' };
            startHeartbeat();
            emit('matched', { opponentName: opponent.name, myColor: 'black' });
          }
          break;
        case 'full':
          if (msg.to === myId) { leaveRoom(); emit('roomfull'); }
          break;
        case 'move':
          if (opponent && msg.id === opponent.id) { lastHb = Date.now(); emit('move', msg); }
          break;
        case 'emote':
          if (opponent && msg.id === opponent.id) { lastHb = Date.now(); emit('emote', msg.k); }
          break;
        case 'rematch':
          if (opponent && msg.id === opponent.id) emit('rematch');
          break;
        case 'syncreq':
          if (opponent && msg.id === opponent.id) emit('syncreq');
          break;
        case 'state':
          if (opponent && msg.id === opponent.id) emit('state', msg);
          break;
        case 'leave':
          if (opponent && msg.id === opponent.id) { stopHeartbeat(); emit('opponentLeft'); }
          break;
        case 'hb':
          if (opponent && msg.id === opponent.id) lastHb = Date.now();
          break;
      }
    });
    client.on('offline', () => emit('status', 'offline'));
    client.on('reconnect', () => emit('status', 'reconnecting'));
    client.on('connect', () => {
      // Yeniden bağlanınca abonelikleri tazele
      if (topic) client.subscribe(topic);
      if (seeking) client.subscribe(LOBBY);
      emit('status', 'connected');
    });
  }

  function myName() {
    try { return (localStorage.getItem('p_name') || '').replace(/^"|"$/g, '') || 'Oyuncu'; }
    catch (e) { return 'Oyuncu'; }
  }

  function send(type, extra) {
    if (!client || !topic) return;
    client.publish(topic, JSON.stringify(Object.assign({ type, id: myId }, extra || {})));
  }

  // ---------- Oda yönetimi ----------
  async function createRoom() {
    await connect();
    room = randCode();
    topic = PREFIX + 'r/' + room;
    isHost = true;
    opponent = null;
    await subscribe(topic);
    return room;
  }

  async function joinRoom(code) {
    await connect();
    room = code.toUpperCase().trim();
    topic = PREFIX + 'r/' + room;
    isHost = false;
    opponent = null;
    await subscribe(topic);
    send('join', { name: myName() });
    // 8 sn içinde welcome gelmezse oda yok say
    return new Promise((resolve, reject) => {
      const prev = handlers['matched'];
      const t = setTimeout(() => {
        if (!opponent) {
          handlers['matched'] = prev;
          leaveRoom();
          reject(new Error('no-room'));
        }
      }, 8000);
      handlers['matched'] = data => {
        clearTimeout(t);
        handlers['matched'] = prev;
        if (prev) prev(data);
        resolve(data);
      };
    });
  }

  function subscribe(t) {
    return new Promise((res, rej) => client.subscribe(t, e => e ? rej(e) : res()));
  }

  // ---------- Hızlı eşleşme ----------
  async function quickMatch() {
    await connect();
    seeking = true;
    await subscribe(LOBBY);
    client.publish(LOBBY, JSON.stringify({ type: 'seek', id: myId, ts: Date.now() }));
    // 25 sn rakip yoksa vazgeç
    seekTimer = setTimeout(() => {
      if (seeking) { stopSeeking(); emit('seekTimeout'); }
    }, 25000);
  }

  async function onLobby(msg) {
    if (!seeking) return;
    if (msg.type === 'seek') {
      // Bekleyen taraf öneri gönderir (id kıyası çakışmayı azaltır)
      if (myId < msg.id) {
        const code = randCode();
        client.publish(LOBBY, JSON.stringify({ type: 'match', id: myId, to: msg.id, room: code }));
        stopSeeking();
        // Odayı kur ve rakibi bekle
        room = code;
        topic = PREFIX + 'r/' + room;
        isHost = true;
        opponent = null;
        await subscribe(topic);
        emit('quickHosting');
        // 10 sn'de katılmazsa tekrar aramaya dön
        seekTimer = setTimeout(() => {
          if (!opponent) { leaveRoom(); emit('seekTimeout'); }
        }, 10000);
      } else {
        // Büyük id yanıt veremez; kendi aramasını yeniden duyurur ki
        // önce abone olmuş küçük id'li taraf öneriyi gönderebilsin
        client.publish(LOBBY, JSON.stringify({ type: 'seek', id: myId, ts: Date.now() }));
      }
    } else if (msg.type === 'match' && msg.to === myId) {
      stopSeeking();
      try { await joinRoom(msg.room); } catch (e) { emit('seekTimeout'); }
    }
  }

  function stopSeeking() {
    seeking = false;
    if (seekTimer) { clearTimeout(seekTimer); seekTimer = null; }
    if (client) client.unsubscribe(LOBBY);
  }

  // ---------- Kalp atışı ----------
  function startHeartbeat() {
    lastHb = Date.now();
    stopHeartbeatTimers();
    hbTimer = setInterval(() => send('hb'), HB_INTERVAL);
    hbWatch = setInterval(() => {
      if (Date.now() - lastHb > HB_TIMEOUT) {
        stopHeartbeat();
        emit('opponentLost');
      }
    }, 2000);
  }
  function stopHeartbeatTimers() {
    if (hbTimer) { clearInterval(hbTimer); hbTimer = null; }
    if (hbWatch) { clearInterval(hbWatch); hbWatch = null; }
  }
  function stopHeartbeat() { stopHeartbeatTimers(); }

  // ---------- Ayrılma ----------
  function leaveRoom(notify) {
    if (notify && opponent) send('leave');
    stopHeartbeat();
    stopSeeking();
    if (client && topic) client.unsubscribe(topic);
    room = null; topic = null; isHost = false; opponent = null;
  }

  function disconnect() {
    leaveRoom(true);
    if (client) { client.end(true); client = null; }
    connected = false;
  }

  return {
    connect, createRoom, joinRoom, quickMatch, stopSeeking,
    leaveRoom, disconnect, send,
    on: (ev, fn) => { handlers[ev] = fn; },
    isHost: () => isHost,
    getRoom: () => room,
    isInRoom: () => !!(topic && opponent),
    opponentName: () => opponent ? opponent.name : ''
  };
})();

if (typeof module !== 'undefined') module.exports = { Net };
