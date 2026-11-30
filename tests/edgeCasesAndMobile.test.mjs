import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { RoomCountdownController } from '../js/controllers/sync/RoomCountdownController.js';
import { LobbyDialogCoordinator } from '../js/controllers/lobby/LobbyDialogCoordinator.js';
import { LobbyController } from '../js/controllers/LobbyController.js';
import { OrderSubmissionHandler } from '../js/controllers/trade/OrderSubmissionHandler.js';
import { GMManagementHandler } from '../js/controllers/trade/GMManagementHandler.js';
import { PriceControlHandler } from '../js/controllers/board/PriceControlHandler.js';
import { DangerZoneHandler } from '../js/controllers/board/DangerZoneHandler.js';
import { SoundService } from '../js/services/SoundService.js';
import { AppLifecycleService } from '../js/services/AppLifecycleService.js';
import { LobbyViewRenderer } from '../js/renderers/LobbyViewRenderer.js';
import { LobbyInputHandler } from '../js/controllers/lobby/LobbyInputHandler.js';
import { i18n, t } from '../js/services/I18nService.js';

const origWindow = globalThis.window;
const origDocument = globalThis.document;
const origAudio = globalThis.Audio;
const origGetComputedStyle = globalThis.getComputedStyle;

afterEach(() => {
  globalThis.window = origWindow;
  globalThis.document = origDocument;
  globalThis.Audio = origAudio;
  globalThis.getComputedStyle = origGetComputedStyle;
  i18n.setLang('th');
});

describe('Item 1: RoomCountdownController server clock & delete guard', () => {
  it('does not expire or delete an active room when client clock is skewed and server time is unsynced or valid', async () => {
    const deleted = [];
    const timerText = { textContent: '', style: {} };
    const badge = { style: {} };

    globalThis.document = {
      getElementById(id) {
        if (id === 'roomCountdownBadge') return badge;
        if (id === 'roomCountdownTimerText') return timerText;
        return null;
      }
    };

    const controller = new RoomCountdownController({
      state: { roomCode: 'ROOM1', role: 'player', reset() {} },
      renderer: {
        showAutoDismissModal() {},
        showLobby() {}
      },
      firebaseService: {
        isServerTimeSynced: () => false,
        getServerNow: () => 2000,
        async deleteRoomData(code) { deleted.push(code); }
      },
      playerSessionService: { clearRoomSession() {} },
      marketController: { unsubscribeAll() {} }
    });

    try {
      // Simulate expiresAt earlier than getServerNow while time is NOT yet synced
      controller.roomExpiresAt = 1000;
      controller.startRoomCountdownTimer(1000);
      assert.equal(timerText.textContent, '00:00:00');
      assert.equal(controller.isHandlingExpiry, false);
      assert.equal(deleted.length, 0);

      // Simulate synced clock where player's room is still active (now=1000 < expiresAt=5000)
      const controller2 = new RoomCountdownController({
        state: { roomCode: 'ROOM1', role: 'player', reset() {} },
        renderer: { showAutoDismissModal() {}, showLobby() {} },
        firebaseService: {
          isServerTimeSynced: () => true,
          getServerNow: () => 1000,
          async deleteRoomData(code) { deleted.push(code); }
        },
        playerSessionService: { clearRoomSession() {} },
        marketController: { unsubscribeAll() {} }
      });
      controller2.roomExpiresAt = 5000;
      // Fast-forward handleRoomExpired for explicit reset without letting a skewed player delete DB
      const origSetTimeout = globalThis.setTimeout;
      globalThis.setTimeout = (fn) => { fn(); return 0; };
      try {
        await controller2.handleRoomExpired();
      } finally {
        globalThis.setTimeout = origSetTimeout;
      }
      assert.equal(deleted.length, 0);
    } finally {
      controller.stop();
    }
  });
});

describe('Item 2: LobbyDialogCoordinator reset cancel bug', () => {
  it('does NOT reset/delete room when user cancels showConfirmAlert ({ isConfirmed: false })', async () => {
    let deleteCalls = 0;
    const listeners = {};
    const resetBtn = {
      addEventListener(evt, fn) { listeners.reset = fn; },
      removeEventListener() {}
    };
    const closeBtn = {
      addEventListener(evt, fn) { listeners.close = fn; },
      removeEventListener() {}
    };

    const coordinator = new LobbyDialogCoordinator(
      {
        waitingForGMModal: { style: {} },
        waitingCloseBtn: closeBtn,
        waitingResetRoomBtn: resetBtn,
        updateRoomCodeDisplay() {},
        async showConfirmAlert() { return { isConfirmed: false }; },
        showLobby() {},
        showTopToast() {}
      },
      {
        getCurrentUser: () => ({ uid: 'u1' }),
        listenToRoom() { return () => {}; },
        async getRoomStateSnapshot() { return { exists: () => false, val: () => null }; },
        async removeMemberFromRoom() {},
        async resetRoomWithKickAll() { deleteCalls++; },
        async deleteRoomData() { deleteCalls++; }
      }
    );

    const waitPromise = coordinator.waitForGameModeSelection('ABCD');
    await listeners.reset();
    assert.equal(deleteCalls, 0);

    // Cleanup waiter
    await listeners.close().catch(() => {});
    await assert.rejects(() => waitPromise, /USER_CANCELLED_WAITING/);
  });
});

describe('Items 3 & 13: LobbyController returning GM, SERVER_FULL, and ROOM_FULL', () => {
  it('restores returning GM directly by sessionToken without prompting player name', async () => {
    let promptedPlayerName = 0;
    let passedSetupArgs = null;

    const controller = new LobbyController(
      {
        reset() {},
        setGameMode() {},
        setRoomCode() {},
        getPortfolioStats() { return {}; }
      },
      {
        showTopToast() {},
        showDashboard() {},
        updateSpectatorButtonUI() {},
        updateControlsVisibility() {},
        updateRoomCodeDisplay() {},
        updatePortfolioUI() {},
        showErrorAlert() {},
        triggerShakeCodeBox() {},
        clearRoomCodeSlots() {}
      },
      {
        getCurrentUser: () => ({ uid: 'new_gm_uid' }),
        async getRoomStateSnapshot() {
          return { exists: () => true, val: () => ({ roomSettings: { gameMode: 'advance' } }) };
        }
      },
      null,
      {
        getOrCreateSessionToken: () => 'tok_gm'
      }
    );

    controller.sessionCoordinator.inspectRoomAndSession = async () => ({
      isAllowed: true,
      clientIp: '1.2.3.4',
      roomExists: true,
      roomData: { members: { old_gm_uid: { role: 'game_master', displayName: 'GM', sessionToken: 'tok_gm', online: false } } },
      user: { uid: 'new_gm_uid' },
      members: { old_gm_uid: { role: 'game_master', displayName: 'GM', sessionToken: 'tok_gm', online: false } },
      hasActiveGM: true,
      sessionToken: 'tok_gm',
      savedMember: { role: 'game_master', displayName: 'GM' },
      maxPlayers: 5
    });
    controller.dialogCoordinator.promptPlayerNameSelection = async () => {
      promptedPlayerName++;
      return 'ShouldNotAsk';
    };
    controller.roomSetupService.setupOrJoinRoom = async (args) => {
      passedSetupArgs = args;
      return { finalRole: 'game_master', finalDisplayName: 'GM', user: args.user };
    };
    controller.roomSetupService.registerSessionLock = async () => {};
    controller.roomSetupService.configureDisconnectCleanup = () => {};
    controller.roomSetupService.syncLateJoinerBoard = async () => {};

    const ok = await controller.joinOrCreateRoom('R1');
    assert.equal(ok, true);
    assert.equal(promptedPlayerName, 0);
    assert.equal(passedSetupArgs.role, 'game_master');
    assert.equal(passedSetupArgs.displayName, 'GM');
  });

  it('shows SERVER_FULL alert and ROOM_FULL modal without falling back to invalidRoomModal', async () => {
    const calls = { errors: [], invalid: 0, roomFull: [] };
    const controller = new LobbyController(
      { reset() {} },
      {
        showErrorAlert(title, msg) { calls.errors.push({ title, msg }); },
        showInvalidRoomModal() { calls.invalid++; },
        async showRoomFullModal(msg) { calls.roomFull.push(msg); return 'close'; },
        triggerShakeCodeBox() {},
        clearRoomCodeSlots() {}
      },
      {},
      null,
      {}
    );

    controller.sessionCoordinator.inspectRoomAndSession = async () => ({
      isAllowed: false,
      reason: 'SERVER_FULL',
      message: 'Server Full Test'
    });
    assert.equal(await controller.joinOrCreateRoom('R2'), false);
    assert.equal(calls.errors.length, 1);
    assert.equal(calls.errors[0].msg, 'Server Full Test');
    assert.equal(calls.invalid, 0);

    controller.sessionCoordinator.inspectRoomAndSession = async () => ({
      isAllowed: false,
      reason: 'ROOM_FULL',
      maxPlayers: 5
    });
    assert.equal(await controller.joinOrCreateRoom('R3'), false);
    assert.equal(calls.roomFull.length, 1);
    assert.match(calls.roomFull[0], /5/);
    assert.equal(calls.invalid, 0);
  });
});

describe('Items 4 & 14: OrderSubmissionHandler, GMManagementHandler & PriceControlHandler locks', () => {
  it('handles portfolio=null cleanly and prevents concurrent double-tap stock & debt order submissions', async () => {
    let submittedCount = 0;
    let releaseServerCheck;
    const gate = new Promise((r) => { releaseServerCheck = r; });

    const handler = new OrderSubmissionHandler(
      {
        roomCode: 'R1',
        playerName: 'Alice',
        portfolio: null,
        pendingOrders: {},
        boardStocks: { KTF: { value: 5000 } },
        getPortfolioStats() { return {}; }
      },
      {
        showErrorAlert() {},
        updatePortfolioUI() {},
        updatePlayerPendingOrdersUI() {},
        showTopToast() {}
      },
      {
        getCurrentUser: () => ({ uid: 'u1' }),
        async verifyPlayerExistsOnServer() {
          await gate;
          return { exists: true };
        },
        async updateRoom() { submittedCount++; }
      }
    );

    const submitBtn = { disabled: false };
    const p1 = handler.handleStockOrderSubmission('BUY', 'KTF', { submitOrderBtn: submitBtn });
    const p2 = handler.handleStockOrderSubmission('BUY', 'KTF', { submitOrderBtn: submitBtn });
    assert.equal(submitBtn.disabled, true);
    releaseServerCheck();
    await Promise.all([p1, p2]);
    assert.equal(submitBtn.disabled, false);
    assert.equal(submittedCount, 0); // portfolio null -> effectiveAvailableCash=0 < 5000 without throwing TypeError!

    // Now test concurrent debt submission lock
    let debtWriteCount = 0;
    let releaseDebtGate;
    const debtGate = new Promise((r) => { releaseDebtGate = r; });
    handler.state.portfolio = { cash: 20000, stocks: {}, debt: {} };
    handler.firebaseService.verifyPlayerExistsOnServer = async () => {
      await debtGate;
      return { exists: true };
    };
    handler.firebaseService.updateRoom = async () => { debtWriteCount++; };

    const d1 = handler.submitDebtOrder('INVEST', 'fixAccount');
    const d2 = handler.submitDebtOrder('INVEST', 'fixAccount');
    releaseDebtGate();
    await Promise.all([d1, d2]);
    assert.equal(debtWriteCount, 1);
  });

  it('prevents GMManagementHandler.deductPlayerExpense from firing twice on double tap', async () => {
    let txCalls = 0;
    let releaseLoad;
    const loadGate = new Promise((r) => { releaseLoad = r; });

    const handler = new GMManagementHandler(
      {
        roomCode: 'R1',
        canUndo: () => false,
        canRedo: () => false,
        pushUndoSnapshot() {}
      },
      {
        updateHistoryControlsUI() {},
        showTopToast() {},
        showErrorAlert() {}
      },
      {
        async getRoomStateSnapshot() {
          await loadGate;
          return { val: () => ({ members: { u1: { displayName: 'Alice', portfolio: { cash: 20000 } } } }) };
        },
        async getBoardSnapshot() { return { val: () => ({ stocks: [] }) }; },
        async adjustPlayerCashWithTransaction() {
          txCalls++;
          return { success: true, newCash: 19000 };
        }
      }
    );

    const p1 = handler.deductPlayerExpense('u1', 1000);
    const p2 = handler.deductPlayerExpense('u1', 1000);
    releaseLoad();
    await Promise.all([p1, p2]);
    assert.equal(txCalls, 1);
  });

  it('prevents concurrent PriceControlHandler clicks and syncs latest board snapshot before stepping', async () => {
    let updateBoardCalls = 0;
    let releaseSnap;
    const snapGate = new Promise((r) => { releaseSnap = r; });
    let syncedFromServer = false;
    globalThis.document = { getElementById: () => null };

    const handler = new PriceControlHandler(
      {
        roomCode: 'R1',
        role: 'game_master',
        isSpectating: false,
        boardStocks: [{ name: 'KTF', value: 5000 }],
        updateFromFirebaseBoard() { syncedFromServer = true; },
        getUpdatedStocksForUp() { return [{ name: 'KTF', value: 5900 }]; },
        pushUndoSnapshot() {},
        canUndo: () => true,
        canRedo: () => false
      },
      {
        priceGrid: {
          addEventListener(evt, fn) { this._click = fn; }
        },
        updateHistoryControlsUI() {},
        showTopToast() {}
      },
      {
        async getBoardSnapshot() {
          await snapGate;
          return { val: () => ({ stocks: [{ name: 'KTF', value: 5000 }] }) };
        },
        async getRoomStateSnapshot() { return { val: () => ({ members: {} }) }; },
        async updateStocksBoard() { updateBoardCalls++; }
      }
    );

    handler.bindPriceControls();
    const clickEvent = {
      target: {
        closest(sel) {
          if (sel === '.control-btn') return { classList: { contains: (c) => c === 'up' }, closest: () => ({ querySelector: () => ({ textContent: 'KTF' }) }) };
          return null;
        }
      }
    };

    const p1 = handler.renderer.priceGrid._click(clickEvent);
    const p2 = handler.renderer.priceGrid._click(clickEvent);
    releaseSnap();
    await Promise.all([p1, p2]);

    assert.equal(syncedFromServer, true);
    assert.equal(updateBoardCalls, 1);
  });
});

describe('Items 8, 9, 10, 12, 16: Sound, Back Leave, IME, DangerZone & LobbyViewRenderer', () => {
  it('DangerZoneHandler price reset skips creating portfolio for GM and clears lastExpenseDeducted', async () => {
    let savedRoomUpdate = null;
    const listeners = {};
    const confirmResetBtn = {
      addEventListener(evt, fn) { listeners.confirmReset = fn; }
    };
    globalThis.document = {
      getElementById(id) { return id === 'confirmResetBtn' ? confirmResetBtn : null; },
      addEventListener() {}
    };

    const dz = new DangerZoneHandler({
      state: {
        roomCode: 'R1',
        role: 'game_master',
        isSpectating: false,
        originalCards: [],
        sortStates: {},
        selectedSectors: new Set(),
        getResetStocks: () => [],
        resetFilters() {}
      },
      renderer: {
        updateHistoryControlsUI() {},
        updateSortButtonsUI() {},
        updateSectorPillsUI() {},
        clearAllCardAnimations() {},
        closeConfirmModal() {},
        showTopToast() {}
      },
      firebaseService: {
        async getRoomStateSnapshot() {
          return {
            val: () => ({
              members: {
                gm1: { role: 'game_master', displayName: 'GM' },
                p1: { role: 'player', displayName: 'Alice', portfolio: { cash: 50000 } }
              }
            })
          };
        },
        async updateRoom(code, payload) { savedRoomUpdate = payload; },
        async setStocksBoard() {}
      }
    });

    dz.bindDangerZone();
    await listeners.confirmReset();

    assert.equal(savedRoomUpdate.members.gm1.portfolio, undefined);
    assert.equal(savedRoomUpdate.members.p1.portfolio.cash, 20000);
    assert.equal(savedRoomUpdate.lastExpenseDeducted, null);
  });

  it('SoundService avoids eager 18 Audio objects, skips pool loop when Web Audio unlocks, and handles interrupted state', async () => {
    let audioConstructorCount = 0;
    let resumeCalls = 0;
    let stateChangeCb = null;

    globalThis.Audio = function FakeAudio() {
      audioConstructorCount++;
      this.play = async () => {};
      this.pause = () => {};
    };
    const fakeCtx = {
      state: 'interrupted',
      destination: {},
      async resume() {
        resumeCalls++;
        this.state = 'running';
      },
      createBuffer() { return {}; },
      createBufferSource() { return { connect() {}, start() {} }; },
      addEventListener(evt, cb) { if (evt === 'statechange') stateChangeCb = cb; }
    };
    globalThis.window = { AudioContext: function () { return fakeCtx; } };
    globalThis.document = {
      addEventListener() {},
      removeEventListener() {}
    };

    const sound = new SoundService();
    assert.equal(audioConstructorCount, 0);

    await sound._unlockAudio();
    assert.equal(resumeCalls, 1);
    assert.equal(sound.unlocked, true);
    assert.equal(audioConstructorCount, 0); // HTML5 pool skipped completely!

    // Simulate iOS phone call interrupting audio context
    fakeCtx.state = 'interrupted';
    stateChangeCb();
    assert.equal(sound.unlocked, false);

    sound.playSound('approve');
    assert.equal(resumeCalls, 2);
  });

  it('AppLifecycleService invokes onLeaveRoom directly on popstate confirm without double click', async () => {
    let popstateHandler = null;
    let onLeaveRoomCalls = 0;
    let leaveBtnClicks = 0;

    globalThis.window = {
      history: { pushState() {} },
      addEventListener(evt, fn) { if (evt === 'popstate') popstateHandler = fn; }
    };
    globalThis.document = {
      getElementById(id) {
        if (id === 'leaveRoomBtn') return { click() { leaveBtnClicks++; } };
        return null;
      }
    };

    const lifecycle = new AppLifecycleService({
      state: { roomCode: 'R1' },
      renderer: {
        async showConfirmAlert() { return { isConfirmed: true }; }
      },
      firebaseService: {},
      playerSessionService: null,
      onEvicted: () => {},
      onRoomExpired: () => {},
      onLeaveRoom: async () => { onLeaveRoomCalls++; }
    });

    lifecycle.bindGlobalProtectionEvents();
    await popstateHandler();
    assert.equal(onLeaveRoomCalls, 1);
    assert.equal(leaveBtnClicks, 0);
  });

  it('LobbyInputHandler defers cleanup while Android IME is composing and sanitizes on compositionend', () => {
    globalThis.document = {
      getElementById: () => null,
      querySelector: () => null
    };
    const events = {};
    const fakeInput = {
      value: '',
      selectionStart: 0,
      selectionEnd: 0,
      closest() { return null; },
      addEventListener(evt, fn) { events[evt] = fn; },
      setSelectionRange(s, e) { this.selectionStart = s; this.selectionEnd = e; }
    };
    const handler = new LobbyInputHandler({ roomCodeInput: fakeInput });
    handler.bindInputEvents();

    // During IME composition: must NOT overwrite value or call setSelectionRange
    events.compositionstart();
    fakeInput.value = 'ab$';
    events.input({ target: fakeInput, isComposing: true });
    assert.equal(fakeInput.value, 'ab$');

    // On compositionend: sanitizes cleanly to uppercase alphanumeric
    fakeInput.selectionStart = 3;
    fakeInput.selectionEnd = 3;
    events.compositionend({ target: fakeInput });
    assert.equal(fakeInput.value, 'AB');
  });

  it('LobbyViewRenderer preserves localized checking text and safely handles shake without element.animate', () => {
    const textSpan = { textContent: '' };
    const indicator = {
      style: { setProperty() {} },
      querySelector: () => textSpan
    };
    const codeBox = { closest: () => null };
    globalThis.document = {
      getElementById: () => null,
      querySelector: () => codeBox
    };

    const view = new LobbyViewRenderer({
      lobbyForm: { classList: { add() {}, remove() {} } },
      roomCodeInput: { value: '', focus() {} },
      joinRoomBtn: { disabled: false, classList: { add() {}, remove() {} }, style: { setProperty() {}, removeProperty() {} } },
      lobbyCheckingIndicator: indicator
    });

    i18n.setLang('th');
    view.setLobbyChecking(false);
    assert.equal(textSpan.textContent, t('lobby.checking'));
    i18n.setLang('en');
    view.setLobbyChecking(false);
    assert.equal(textSpan.textContent, t('lobby.checking'));
    assert.doesNotThrow(() => view.triggerShakeCodeBox());
  });
});
