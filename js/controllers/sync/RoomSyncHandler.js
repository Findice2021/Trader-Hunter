import { TradeService } from '../../services/TradeService.js';
import { PlayerKickService } from '../../services/PlayerKickService.js';
import { RoomEvictionHandler } from './RoomEvictionHandler.js';
import { RoomCountdownController } from './RoomCountdownController.js';
import { GMTransferSyncHandler } from './GMTransferSyncHandler.js';
import { RoomNotificationDispatcher } from './RoomNotificationDispatcher.js';

/**
 * RoomSyncHandler - Realtime Room Synchronization orchestrator delegating eviction,
 * countdown timers, GM takeover/role transitions, and notifications to specialized handlers.
 * Adheres to Single Responsibility Principle (SRP).
 */
export class RoomSyncHandler {
  constructor({ state, renderer, firebaseService, soundService, tradeController, playerSessionService, marketController }) {
    this.state = state;
    this.renderer = renderer;
    this.firebaseService = firebaseService;
    this.soundService = soundService;
    this.tradeController = tradeController;
    this.playerSessionService = playerSessionService;
    this.marketController = marketController;

    this.roomListenerUnsubscribe = null;
    this.prevMemberUids = null;
    this.latestRoomMembers = null;

    this.evictionHandler = new RoomEvictionHandler({
      state, renderer, firebaseService, playerSessionService, marketController
    });
    this.countdownController = new RoomCountdownController({
      state, renderer, firebaseService, playerSessionService, marketController
    });
    this.gmTransferHandler = new GMTransferSyncHandler({
      state, renderer, firebaseService, marketController
    });
    this.notificationDispatcher = new RoomNotificationDispatcher({
      renderer, soundService
    });
  }

  get unsubscribeFn() {
    return this.roomListenerUnsubscribe;
  }

  get roomExpiresAt() {
    return this.countdownController.roomExpiresAt;
  }
  set roomExpiresAt(val) {
    this.countdownController.roomExpiresAt = val;
  }

  get isHandlingExpiry() {
    return this.countdownController.isHandlingExpiry;
  }
  set isHandlingExpiry(val) {
    this.countdownController.isHandlingExpiry = val;
  }

  /**
   * Activates real-time room listener for the given room code.
   */
  activate(code) {
    if (!code) return;

    const user = this.firebaseService.getCurrentUser();
    if (!user) return;

    if (this.roomListenerUnsubscribe) {
      this.roomListenerUnsubscribe();
      this.roomListenerUnsubscribe = null;
    }

    this.roomListenerUnsubscribe = this.firebaseService.listenToRoom(code, async (roomData) => {
      if (!roomData) {
        if (this.state.roomCode) {
          this.handleRoomExpired();
        }
        return;
      }

      const currentUser = this.firebaseService.getCurrentUser();
      const currentUid = currentUser ? currentUser.uid : user.uid;

      // 1. Check room reset, kick signal, or player eviction
      if (this.evictionHandler.handleIfEvicted(code, roomData, currentUid)) {
        return;
      }

      // 2. 3-Hour Room Session Expiration Check & Timer Initialization
      this.countdownController.syncExpiration(code, roomData);

      const orders = roomData.pendingOrders || {};
      this.state.updatePendingOrders(orders);

      // Update real-time room members count & capacity status badge
      this.renderer.updateRoomMembersUI(roomData.members, roomData.roomSettings);

      const members = roomData.members || {};
      this.latestRoomMembers = members;

      // Real-time live update for Kick Player Modal if currently open
      if (this.state.role === 'game_master' && typeof this.renderer.isKickPlayerModalOpen === 'function' && this.renderer.isKickPlayerModalOpen()) {
        const eligiblePlayers = PlayerKickService.getEligiblePlayers(members, currentUid);
        this.renderer.updateKickPlayerList(eligiblePlayers);
      }

      // 3. GM Disconnect / Takeover Transfer Election Handler
      this.gmTransferHandler.syncTransferElection(code, roomData, currentUid);

      // 4. Detect members who left the room and purge their data from undo/redo history
      const currentMemberUids = new Set(Object.keys(members));
      if (this.prevMemberUids) {
        this.prevMemberUids.forEach(uid => {
          if (!currentMemberUids.has(uid)) {
            if (typeof this.state.purgeUserData === 'function') {
              this.state.purgeUserData(uid);
            } else if (typeof this.state.removeMemberFromHistory === 'function') {
              this.state.removeMemberFromHistory(uid);
            }
          }
        });
      }
      this.prevMemberUids = currentMemberUids;

      if (roomData.roomSettings && roomData.roomSettings.gameMode) {
        this.state.setGameMode(roomData.roomSettings.gameMode);
      }

      // 5. Sync current member portfolio, role transitions, and UI
      if (members[currentUid]) {
        const memberData = members[currentUid];
        if (memberData.online === false && !(this.marketController && this.marketController.isBeingKicked)) {
          this.firebaseService.setMemberOnlineStatus(code, currentUid, true);
        }
        const prevRole = this.state.role;
        this.state.updatePortfolioFromMemberData(memberData);

        await this.gmTransferHandler.handleRoleTransition(code, roomData, currentUid, prevRole, memberData);

        const stats = this.state.getPortfolioStats();
        this.renderer.updatePortfolioUI(stats, this.state.portfolio, this.state.boardStocks, orders, currentUid);
        const debtData = TradeService.calculateDebtInstrumentsValue(this.state.portfolio?.debt);
        this.renderer.updateDebtInstrumentsUI(
          debtData,
          async (key) => { if (this.tradeController) await this.tradeController.submitDebtOrder('INVEST', key); },
          async (key) => { if (this.tradeController) await this.tradeController.submitDebtOrder('REDEEM', key); }
        );
        if (this.tradeController && this.tradeController.refreshDropdownOptions) {
          this.tradeController.refreshDropdownOptions();
        }
      }

      this.renderer.updatePlayerPendingOrdersUI(orders, currentUid);

      // 6. Player: Detect Trade Approval/Rejection/Salary/Dividend/Interest/Expense notifications
      if (this.state.role === 'player') {
        this.notificationDispatcher.dispatchPlayerNotifications(roomData, currentUid);
      }

      // 7. GM: Detect New Player Order Arrival & refresh Management view
      if (this.state.role === 'game_master' && !this.state.isSpectating) {
        this.notificationDispatcher.dispatchGMOrderNotifications(orders);
        if (this.marketController) {
          await this.marketController.refreshManagementView(roomData);
        }
      } else {
        if (this.renderer.gmPendingOrdersSection) {
          this.renderer.gmPendingOrdersSection.style.display = 'none';
        }
        if (this.renderer.gmPlayerSalarySection) {
          this.renderer.gmPlayerSalarySection.style.display = 'none';
        }
        if (this.renderer.gmPlayerDividendSection) {
          this.renderer.gmPlayerDividendSection.style.display = 'none';
        }
        if (this.renderer.gmPlayerDebtInterestSection) {
          this.renderer.gmPlayerDebtInterestSection.style.display = 'none';
        }
      }
    });
  }

  startRoomCountdownTimer(expiresAt) {
    this.countdownController.startRoomCountdownTimer(expiresAt);
  }

  async handleRoomExpired(customTitle = null, customMessage = null) {
    return this.countdownController.handleRoomExpired(customTitle, customMessage);
  }

  unsubscribe() {
    this.countdownController.stop();

    if (this.roomListenerUnsubscribe) {
      this.roomListenerUnsubscribe();
      this.roomListenerUnsubscribe = null;
    }
    this.prevMemberUids = null;
    this.notificationDispatcher.reset();
    this.gmTransferHandler.reset();
  }

  reset() {
    this.unsubscribe();
  }
}
