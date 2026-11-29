// Platform layer for the standalone web build (ballvsball.vercel.app).
// No third-party game-portal SDK: saves go to localStorage, and there are no ads,
// accounts or portal invite links. The API is kept so the rest of the game calls it unchanged.
(function () {
  const BB = window.BB;
  const listeners = {};
  const none = () => null;

  BB.sdk = {
    env: 'standalone',
    ready: false,
    playing: false,
    adPlaying: false,
    t0: 0,

    on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
    emit(evt, a) { (listeners[evt] || []).forEach((fn) => { try { fn(a); } catch (e) { console.error(e); } }); },
    async init() {},

    loadingStart() {}, loadingStop() {}, happytime() {},
    gameplayStart() { this.playing = true; },
    gameplayStop() { this.playing = false; },
    get muteAudio() { return false; },

    getItem(key) { try { return window.localStorage.getItem(key); } catch (e) { return null; } },
    setItem(key, val) { try { window.localStorage.setItem(key, val); } catch (e) { /* storage unavailable */ } },

    // No ads in this build: callers already treat 'unavailable' as "skip the ad".
    requestAd() { return Promise.resolve('unavailable'); },
    rewarded() { return Promise.resolve('unavailable'); },
    async maybeMidgame() {},

    inviteLink: none, getInviteParam: none,
    async getUser() { return null; }, async login() { return null; },
    showInvite() {}, hideInvite() {}, instantMultiplayer() { return false; },
    updateRoom() {}, onJoinRoom() {},
  };
})();
