/**
 * DangerZoneHandler - Dedicated controller responsible for Danger Zone operations
 * including resetting market stock prices and atomic room purging with kick-all to lobby.
 * Also handles Player Danger Zone emergency actions (Become GM, Reset Game) for cases
 * where the GM is stuck or offline.
 * Adheres to Single Responsibility Principle (SRP).
 */
import { t } from '../../services/I18nService.js';

export class DangerZoneHandler {
  constructor({ state, renderer, firebaseService, marketController = null, playerSessionService = null, onPriceReset = null, onBecomeGM = null }) {
    this.state = state;
    this.renderer = renderer;
    this.firebaseService = firebaseService;
    this.marketController = marketController;
    this.playerSessionService = playerSessionService;
    this.onPriceReset = onPriceReset;
    this.onBecomeGM = onBecomeGM;
  }

  /**
   * Binds Danger Zone Reset Market Price and Reset Entire Game Room buttons.
   */
  bindDangerZone() {
    
    const openTransferProfileModalBtn = document.getElementById('openTransferProfileModalBtn');
    if (openTransferProfileModalBtn) {
      openTransferProfileModalBtn.addEventListener('click', async () => {
        if (this.state.role !== 'game_master') return;
        
        try {
          const roomSnap = await this.firebaseService.getRoomStateSnapshot(this.state.roomCode);
          if (roomSnap && roomSnap.exists()) {
            const members = roomSnap.val().members || {};
            const offlinePlayers = [];
            const onlinePlayers = [];
            
            Object.entries(members).forEach(([uid, m]) => {
              if (m.role === 'player') {
                if (m.online === false) {
                  offlinePlayers.push({ uid, ...m });
                } else {
                  onlinePlayers.push({ uid, ...m });
                }
              }
            });

            this.renderer.showTransferProfileModal(offlinePlayers, onlinePlayers, async (oldUid, newUid) => {
                const res = await this.firebaseService.transferPlayerProfile(this.state.roomCode, oldUid, newUid);
                if (res && res.success) {
                  this.renderer.showTopToast(t('toast.successTitle'), t('toast.profileTransferSuccess'), "success");
                } else {
                  this.renderer.showTopToast(t('toast.errorTitle'), t('toast.profileTransferFailed', { reason: res?.reason || "Unknown error" }), "error");
                }
              });
          }
        } catch (e) {
          console.error("Failed to load members for transfer profile:", e);
        }
      });
    }

    if (this.renderer.resetMarketBtn) {
      this.renderer.resetMarketBtn.addEventListener('click', () => {
        if (this.state.role !== 'game_master') return;
        this.renderer.openConfirmModal();
      });
    }

    const closeConfirm = () => this.renderer.closeConfirmModal();
    
    const closeConfirmBtn = document.getElementById('closeConfirmModalBtn');
    const cancelResetBtn = document.getElementById('cancelResetBtn');
    
    if (closeConfirmBtn) closeConfirmBtn.addEventListener('click', closeConfirm);
    if (cancelResetBtn) cancelResetBtn.addEventListener('click', closeConfirm);
    
    if (this.renderer.confirmModal) {
      this.renderer.confirmModal.addEventListener('click', (e) => {
        if (e.target === this.renderer.confirmModal) closeConfirm();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.renderer.confirmModal && (this.renderer.confirmModal.classList.contains('show') || this.renderer.confirmModal.style.display === 'flex')) {
        closeConfirm();
      }
    });

    const confirmResetBtn = document.getElementById('confirmResetBtn');
    if (confirmResetBtn) {
      confirmResetBtn.addEventListener('click', async () => {
        if (this.state.role !== 'game_master' || this.state.isSpectating) return;

        const resetStocks = this.state.getResetStocks();
        try {
          const roomSnapshot = await this.firebaseService.getRoomStateSnapshot(this.state.roomCode);
          const roomData = roomSnapshot ? roomSnapshot.val() : null;

          const resetMembers = {};
          if (roomData && roomData.members) {
            Object.entries(roomData.members).forEach(([uid, member]) => {
              if (member && member.role === 'game_master') { resetMembers[uid] = { ...member }; return; }
              resetMembers[uid] = {
                ...member,
                portfolio: {
                  cash: 20000,
                  stocks: {},
                  debt: {}
                }
              };
            });
          }

          await this.firebaseService.updateRoom(this.state.roomCode, {
            stocks: resetStocks,
            members: resetMembers,
            pendingOrders: null,
            lastProcessedOrder: null,
            lastSalaryReceived: null,
            lastDividendReceived: null,
            lastDebtInterestReceived: null,
            lastExpenseDeducted: null
          });
          await this.firebaseService.setStocksBoard(this.state.roomCode, resetStocks, true);

          this.state.undoStack = [];
          this.state.redoStack = [];
          this.state.pendingOrders = {};
          this.renderer.updateHistoryControlsUI(true, false, false);

          this.state.resetFilters();
          this.renderer.updateSortButtonsUI(this.state.sortStates);
          this.renderer.updateSectorPillsUI(this.state.selectedSectors);
          this.renderer.clearAllCardAnimations(this.state.originalCards);

          if (typeof this.onPriceReset === 'function') {
            this.onPriceReset();
          }
          closeConfirm();
          this.renderer.showTopToast(t('toast.priceResetTitle'), t('toast.priceResetSuccess'), "warning");
        } catch (error) {
          console.error("Failed to reset price in database:", error);
        }
      });
    }

    // Reset Game (Purge room data and return everyone to lobby)
    if (this.renderer.resetRoomDataBtn) {
      this.renderer.resetRoomDataBtn.addEventListener('click', () => {
        if (this.state.role !== 'game_master' || this.state.isSpectating) return;
        this.renderer.openConfirmResetRoomModal();
      });
    }

    const closeResetRoomConfirm = () => this.renderer.closeConfirmResetRoomModal();
    const cancelResetRoomBtn = document.getElementById('cancelResetRoomBtn');
    if (cancelResetRoomBtn) cancelResetRoomBtn.addEventListener('click', closeResetRoomConfirm);

    if (this.renderer.confirmResetRoomModal) {
      this.renderer.confirmResetRoomModal.addEventListener('click', (e) => {
        if (e.target === this.renderer.confirmResetRoomModal) closeResetRoomConfirm();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.renderer.confirmResetRoomModal && (this.renderer.confirmResetRoomModal.classList.contains('show') || this.renderer.confirmResetRoomModal.style.display === 'flex')) {
        closeResetRoomConfirm();
      }
    });

    const confirmResetRoomBtn = document.getElementById('confirmResetRoomBtn');
    if (confirmResetRoomBtn) {
      confirmResetRoomBtn.addEventListener('click', async () => {
        if (this.state.isSpectating) return;
        try {
          closeResetRoomConfirm();

          const code = this.state.roomCode;
          if (!code) return;

          const resetStocks = this.state.getResetStocks();

          // Unsubscribe GM listeners first to prevent receiving player-kick reset event
          if (this.marketController) {
            this.marketController.unsubscribeAll();
          }

          // Reset room state on cloud and kick all participants atomically
          await this.firebaseService.resetRoomWithKickAll(code, resetStocks);

          // Clear GM local action history & session
          this.state.undoStack = [];
          this.state.redoStack = [];
          this.state.pendingOrders = {};
          this.renderer.updateHistoryControlsUI(true, false, false);
          this.state.resetFilters();

          if (this.playerSessionService && code) {
            this.playerSessionService.clearRoomSession(code);
          }

          this.state.reset();
          this.renderer.hideGMTransferModal();
          this.renderer.hidePlayerNameModal();
          this.renderer.showLobby();
          this.renderer.showErrorAlert(t('alert.resetGameSuccessTitle'), t('alert.resetGameSuccessMsg'));
        } catch (error) {
          console.error("Failed to reset game in database:", error);
          this.renderer.showErrorAlert(t('common.error'), t('alert.resetGameFailedMsg'));
        }
      });
    }
  }

  /**
   * Binds Player Danger Zone emergency buttons:
   * - Become GM: Claims GM role atomically when GM is stuck/offline.
   * - Reset Game: Resets room and returns all players to lobby.
   */
  bindPlayerDangerZone() {
    const becomeGmBtn = document.getElementById('playerBecomeGmBtn');
    if (becomeGmBtn) {
      becomeGmBtn.addEventListener('click', async () => {
        if (this.state.role !== 'player') return;

        const confirmResult = await this.renderer.showConfirmAlert(
          t('alert.becomeGmTitle'),
          t('alert.becomeGmMsg'),
          t('common.confirm'),
          t('common.cancel')
        );
        if (!confirmResult || !confirmResult.isConfirmed) return;

        try {
          const currentUser = this.firebaseService.getCurrentUser();
          const currentUid = currentUser ? currentUser.uid : null;
          const playerName = this.state.playerName || 'Player';

          const { success } = await this.firebaseService.forceClaimGMRole(
            this.state.roomCode,
            currentUid,
            playerName
          );

          if (success) {
            if (typeof this.onBecomeGM === 'function') {
              this.onBecomeGM();
            }
            this.renderer.showTopToast(
              t('toast.becomeGmTitle'),
              t('toast.becomeGmSuccess'),
              "success"
            );
          } else {
            this.renderer.showErrorAlert(
              t('alert.claimFailedTitle'),
              t('alert.claimFailedMsg')
            );
          }
        } catch (error) {
          console.error("[DangerZoneHandler] Failed to force-claim GM role:", error);
          this.renderer.showErrorAlert(t('common.error'), t('alert.becomeGmErrorMsg'));
        }
      });
    }

    const playerResetGameBtn = document.getElementById('playerResetGameBtn');
    if (playerResetGameBtn) {
      playerResetGameBtn.addEventListener('click', async () => {
        if (this.state.role !== 'player') return;
        this.renderer.openConfirmResetRoomModal();
      });
    }
  }
}
