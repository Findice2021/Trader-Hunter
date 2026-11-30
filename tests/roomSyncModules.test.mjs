import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RoomEvictionHandler } from '../js/controllers/sync/RoomEvictionHandler.js';
import { RoomNotificationDispatcher } from '../js/controllers/sync/RoomNotificationDispatcher.js';
import { GMTransferSyncHandler } from '../js/controllers/sync/GMTransferSyncHandler.js';
import { AppLifecycleService } from '../js/services/AppLifecycleService.js';

function createEvictionMocks(role = 'player') {
  const calls = { clearedKicks: [], clearedSessions: [], alerts: [], unsub: 0, reset: 0, lobby: 0 };
  const handler = new RoomEvictionHandler({
    state: { role, reset: () => { calls.reset++; } },
    renderer: {
      hideGMTransferModal: () => {},
      hideKickPlayerModal: () => {},
      hidePlayerNameModal: () => {},
      showLobby: () => { calls.lobby++; },
      showErrorAlert: (title, msg) => calls.alerts.push({ title, msg })
    },
    firebaseService: {
      clearKickedMember: async (code, uid) => { calls.clearedKicks.push({ code, uid }); }
    },
    playerSessionService: {
      clearRoomSession: (code) => calls.clearedSessions.push(code)
    },
    marketController: {
      unsubscribeAll: () => { calls.unsub++; }
    }
  });
  return { handler, calls };
}

describe('RoomEvictionHandler', () => {
  it('evicts player on room reset while skipping eviction alert for GM', () => {
    const gm = createEvictionMocks('game_master');
    assert.equal(gm.handler.handleIfEvicted('R1', { isReset: true }, 'gm1'), true);
    assert.equal(gm.calls.lobby, 0);

    const player = createEvictionMocks('player');
    assert.equal(player.handler.handleIfEvicted('R1', { status: 'RESET' }, 'u1'), true);
    assert.equal(player.calls.unsub, 1);
    assert.equal(player.calls.reset, 1);
    assert.equal(player.calls.lobby, 1);
    assert.deepEqual(player.calls.clearedSessions, ['R1']);
    assert.equal(player.calls.alerts.length, 1);
  });

  it('evicts kicked player and clears kickedMembers signal', () => {
    const { handler, calls } = createEvictionMocks('player');
    const evicted = handler.handleIfEvicted(
      'R2',
      { kickedMembers: { u1: { reason: 'GM_KICKED' } }, members: { u1: { role: 'player' } } },
      'u1'
    );
    assert.equal(evicted, true);
    assert.deepEqual(calls.clearedKicks, [{ code: 'R2', uid: 'u1' }]);
    assert.equal(calls.alerts[0].title, 'ถูกให้ออกจากห้อง');
  });

  it('evicts player missing from members and keeps active player in room', () => {
    const missing = createEvictionMocks('player');
    assert.equal(missing.handler.handleIfEvicted('R3', { members: { u2: {} } }, 'u1'), true);
    assert.equal(missing.calls.lobby, 1);

    const active = createEvictionMocks('player');
    assert.equal(active.handler.handleIfEvicted('R3', { members: { u1: { role: 'player' } } }, 'u1'), false);
    assert.equal(active.calls.lobby, 0);
  });
});

describe('RoomNotificationDispatcher', () => {
  it('dispatches player financial/order notifications once per timestamp', () => {
    const toasts = [];
    const sounds = [];
    const dispatcher = new RoomNotificationDispatcher({
      renderer: { showTopToast: (title, msg, type) => toasts.push({ title, msg, type }) },
      soundService: {
        playApprove: () => sounds.push('approve'),
        playReject: () => sounds.push('reject'),
        playReceiveMoney: () => sounds.push('money'),
        playDownPrice: () => sounds.push('down'),
        playWarning: () => sounds.push('warning')
      }
    });

    const roomData = {
      lastProcessedOrder: { u1: { status: 'APPROVED', type: 'BUY', symbol: 'KTF', volume: 1, timestamp: 100 } },
      lastSalaryReceived: { u1: { amount: 10000, timestamp: 200 } },
      lastDividendReceived: { u1: { amount: 2000, timestamp: 300 } },
      lastDebtInterestReceived: { u1: { amount: 500, timestamp: 400 } },
      lastExpenseDeducted: { u1: { amount: 1000, timestamp: 500 } }
    };

    dispatcher.dispatchPlayerNotifications(roomData, 'u1');
    assert.equal(toasts.length, 5);
    assert.deepEqual(sounds, ['approve', 'money', 'money', 'money', 'down']);

    // Repeat with same timestamps -> no duplicates
    dispatcher.dispatchPlayerNotifications(roomData, 'u1');
    assert.equal(toasts.length, 5);
  });

  it('dispatches GM new order warning only after baseline snapshot', () => {
    const toasts = [];
    const sounds = [];
    const dispatcher = new RoomNotificationDispatcher({
      renderer: { showTopToast: (title, msg, type) => toasts.push({ title, msg, type }) },
      soundService: { playWarning: () => sounds.push('warning') }
    });

    dispatcher.dispatchGMOrderNotifications({ o1: { username: 'A', type: 'BUY', symbol: 'KTF' } });
    assert.equal(toasts.length, 0);

    dispatcher.dispatchGMOrderNotifications({
      o1: { username: 'A', type: 'BUY', symbol: 'KTF' },
      o2: { username: 'B', type: 'SELL', symbol: 'ABF' }
    });
    assert.equal(toasts.length, 1);
    assert.equal(sounds.length, 1);
  });
});

function createGMTransferMocks({ role = 'player', graceMs = 40 } = {}) {
  const calls = {
    triggered: [],
    cleared: [],
    shown: [],
    hides: 0,
    toasts: []
  };
  let lastOnDecline = null;

  const state = {
    role,
    playerName: role === 'game_master' ? 'GM' : 'Alice',
    gameMode: 'advance',
    portfolio: null,
    isSpectating: false,
    setRole(nextRole) { this.role = nextRole; },
    setPlayerName(name) { this.playerName = name; }
  };

  const renderer = {
    showGMTransferModal(onClaim, onDecline) {
      lastOnDecline = onDecline;
      calls.shown.push({ onClaim, onDecline });
    },
    hideGMTransferModal() {
      calls.hides++;
    },
    showTopToast(title, msg, type) {
      calls.toasts.push({ title, msg, type });
    },
    updateControlsVisibility() {},
    updateSpectatorButtonUI() {}
  };

  const firebaseService = {
    triggerGMTransfer(code) { calls.triggered.push(code); },
    clearGMTransferRequest(code) { calls.cleared.push(code); },
    configureDisconnectCleanup() {}
  };

  const handler = new GMTransferSyncHandler({
    state,
    renderer,
    firebaseService,
    marketController: null,
    graceMs
  });

  return {
    handler,
    calls,
    triggerDecline: () => { if (lastOnDecline) lastOnDecline(); }
  };
}

describe('GMTransferSyncHandler', () => {
  it('suppresses modal when GM is online and clears stale active request if current user is GM', () => {
    const { handler, calls } = createGMTransferMocks({ role: 'game_master' });
    try {
      handler.syncTransferElection('R1', {
        members: {
          gm1: { role: 'game_master', online: true },
          u1: { role: 'player', online: true }
        },
        gmTransferRequest: { active: true, claimedBy: null, timestamp: 1000 }
      }, 'gm1');

      assert.equal(calls.hides, 1);
      assert.equal(calls.shown.length, 0);
      assert.equal(calls.triggered.length, 0);
      assert.deepEqual(calls.cleared, ['R1']);
    } finally {
      handler.reset();
    }
  });

  it('waits out grace period for offline GM and cancels if GM returns online', async () => {
    const { handler, calls } = createGMTransferMocks({ role: 'player', graceMs: 60 });
    try {
      const offlineRoom = {
        members: {
          gm1: { role: 'game_master', online: false },
          u1: { role: 'player', online: true }
        }
      };

      handler.syncTransferElection('R1', offlineRoom, 'u1');
      assert.equal(calls.triggered.length, 0);
      assert.equal(calls.shown.length, 0);

      // GM returns online before grace expires
      handler.syncTransferElection('R1', {
        members: {
          gm1: { role: 'game_master', online: true },
          u1: { role: 'player', online: true }
        }
      }, 'u1');

      await new Promise(r => setTimeout(r, 90));
      assert.equal(calls.triggered.length, 0);
      assert.equal(calls.shown.length, 0);
    } finally {
      handler.reset();
    }
  });

  it('triggers takeover and opens modal after offline GM exceeds grace period', async () => {
    const { handler, calls } = createGMTransferMocks({ role: 'player', graceMs: 30 });
    try {
      const offlineRoom = {
        members: {
          gm1: { role: 'game_master', online: false },
          u1: { role: 'player', online: true }
        }
      };

      handler.syncTransferElection('R1', offlineRoom, 'u1');
      assert.equal(calls.triggered.length, 0);

      await new Promise(r => setTimeout(r, 60));
      assert.deepEqual(calls.triggered, ['R1']);

      handler.syncTransferElection('R1', {
        ...offlineRoom,
        gmTransferRequest: { active: true, claimedBy: null, timestamp: 2000 }
      }, 'u1');
      assert.equal(calls.shown.length, 1);
    } finally {
      handler.reset();
    }
  });

  it('triggers immediately when GM node is missing (explicit leave)', () => {
    const { handler, calls } = createGMTransferMocks({ role: 'player', graceMs: 5000 });
    try {
      handler.syncTransferElection('R1', {
        members: { u1: { role: 'player', online: true } }
      }, 'u1');

      assert.deepEqual(calls.triggered, ['R1']);
    } finally {
      handler.reset();
    }
  });

  it('remembers Decline per transfer timestamp and re-opens on a new transfer round', () => {
    const { handler, calls, triggerDecline } = createGMTransferMocks({ role: 'player', graceMs: 5000 });
    try {
      const roomRound1 = {
        members: { u1: { role: 'player', online: true } },
        gmTransferRequest: { active: true, claimedBy: null, timestamp: 3001 }
      };

      handler.syncTransferElection('R1', roomRound1, 'u1');
      assert.equal(calls.shown.length, 1);

      triggerDecline();

      // Subsequent room updates with the same timestamp must NOT re-open modal
      handler.syncTransferElection('R1', roomRound1, 'u1');
      assert.equal(calls.shown.length, 1);

      // New transfer round (new timestamp) opens modal again
      handler.syncTransferElection('R1', {
        members: { u1: { role: 'player', online: true } },
        gmTransferRequest: { active: true, claimedBy: null, timestamp: 3002 }
      }, 'u1');
      assert.equal(calls.shown.length, 2);
    } finally {
      handler.reset();
    }
  });

  it('triggers new transfer even when a prior claimed request exists', () => {
    const { handler, calls } = createGMTransferMocks({ role: 'player', graceMs: 5000 });
    try {
      handler.syncTransferElection('R1', {
        members: { u1: { role: 'player', online: true } },
        gmTransferRequest: { active: false, claimedBy: 'old_gm', claimedByName: 'OldGM', timestamp: 4000 }
      }, 'u1');

      assert.deepEqual(calls.triggered, ['R1']);
    } finally {
      handler.reset();
    }
  });
});

describe('AppLifecycleService GM recovery', () => {
  async function runVisibilityReverify({ snapExists = true, roomVal = null, role = 'game_master', uid = 'gm1' }) {
    const origWindow = globalThis.window;
    const origDocument = globalThis.document;
    const docListeners = {};
    const calls = { ensure: 0, onlineUpdates: [], cleared: [], evicted: [], expired: 0 };

    globalThis.window = {
      addEventListener() {}
    };
    globalThis.document = {
      visibilityState: 'visible',
      addEventListener(type, fn) { docListeners[type] = fn; }
    };

    try {
      const service = new AppLifecycleService({
        state: {
          roomCode: 'R1',
          role,
          updatePortfolioFromMemberData() {}
        },
        renderer: {},
        firebaseService: {
          ensureConnection() { calls.ensure++; },
          getCurrentUser() { return { uid }; },
          async getRoomStateSnapshot() {
            return { exists: () => snapExists, val: () => roomVal };
          },
          async setMemberOnlineStatus(code, userId, isOnline) {
            calls.onlineUpdates.push({ code, userId, isOnline });
          },
          async clearGMTransferRequest(code) {
            calls.cleared.push(code);
          }
        },
        playerSessionService: null,
        onEvicted: (info) => calls.evicted.push(info),
        onRoomExpired: () => { calls.expired++; }
      });

      service.bindLifecycleReverificationEvents();
      docListeners.visibilitychange();
      await new Promise(r => setTimeout(r, 10));
      return calls;
    } finally {
      globalThis.window = origWindow;
      globalThis.document = origDocument;
    }
  }

  it('restores offline GM online status and clears stale gmTransferRequest on wake-up', async () => {
    const calls = await runVisibilityReverify({
      roomVal: {
        members: { gm1: { role: 'game_master', online: false } },
        gmTransferRequest: { active: true, claimedBy: null, timestamp: 123 }
      }
    });

    assert.equal(calls.ensure, 1);
    assert.deepEqual(calls.onlineUpdates, [{ code: 'R1', userId: 'gm1', isOnline: true }]);
    assert.deepEqual(calls.cleared, ['R1']);
    assert.equal(calls.evicted.length, 0);
  });

  it('evicts GM back to lobby on wake-up if room was reset or GM was removed', async () => {
    const callsReset = await runVisibilityReverify({
      roomVal: { isReset: true, status: 'RESET', members: {} }
    });
    assert.equal(callsReset.evicted.length, 1);
    assert.equal(callsReset.evicted[0].isReset, true);

    const callsMissing = await runVisibilityReverify({
      roomVal: { members: { u2: { role: 'game_master', online: true } } }
    });
    assert.equal(callsMissing.evicted.length, 1);
    assert.equal(callsMissing.evicted[0].isNotInMembers, true);
  });
});
