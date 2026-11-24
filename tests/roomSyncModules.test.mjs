import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RoomEvictionHandler } from '../js/controllers/sync/RoomEvictionHandler.js';
import { RoomNotificationDispatcher } from '../js/controllers/sync/RoomNotificationDispatcher.js';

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
