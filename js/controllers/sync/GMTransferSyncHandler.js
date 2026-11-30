import { GAME_CONFIG } from '../../config/gameConfig.js';
import { t } from '../../services/I18nService.js';

/**
 * GMTransferSyncHandler - Handles realtime GM disconnect takeover elections
 * and live role transitions between Game Master and Player.
 * Adheres to Single Responsibility Principle (SRP).
 */
export class GMTransferSyncHandler {
  constructor({ state, renderer, firebaseService, marketController, graceMs = GAME_CONFIG.GM_DISCONNECT_GRACE_MS }) {
    this.state = state;
    this.renderer = renderer;
    this.firebaseService = firebaseService;
    this.marketController = marketController;
    this.graceMs = graceMs;
    this.prevGMClaimedBy = null;
    this.declinedTransferTimestamp = null;
    this.offlineGmUid = null;
    this.offlineGmDetectedAt = null;
    this.graceTimer = null;
    this._latestSyncArgs = null;
  }

  _clearGraceTimer() {
    if (this.graceTimer) {
      clearTimeout(this.graceTimer);
      this.graceTimer = null;
    }
    this.offlineGmUid = null;
    this.offlineGmDetectedAt = null;
  }

  _notifyClaimedIfChanged(transferReq, currentUid) {
    if (transferReq && transferReq.claimedBy && transferReq.claimedBy !== this.prevGMClaimedBy) {
      this.prevGMClaimedBy = transferReq.claimedBy;
      if (transferReq.claimedBy !== currentUid) {
        const claimedName = transferReq.claimedByName || t('common.player');
        this.renderer.showTopToast(t('toast.newGmElectedTitle'), t('toast.newGmElectedMsg', { name: claimedName }), "approved");
      }
    }
  }

  /**
   * Monitors GM online presence and drives the GM takeover election modal.
   */
  syncTransferElection(code, roomData, currentUid) {
    this._latestSyncArgs = { code, roomData, currentUid };
    const members = roomData.members || {};
    const onlineGmEntry = Object.entries(members).find(([, m]) => m && m.role === 'game_master' && m.online !== false);
    const offlineGmEntry = Object.entries(members).find(([, m]) => m && m.role === 'game_master' && m.online === false);
    const transferReq = roomData.gmTransferRequest;
    const isResetState = Boolean(roomData.isReset || roomData.status === 'RESET');
    const activeMembersCount = Object.values(members).filter(m => m && m.online !== false).length;

    if (isResetState) {
      this._clearGraceTimer();
      this.declinedTransferTimestamp = null;
      this.renderer.hideGMTransferModal();
      return;
    }

    if (onlineGmEntry) {
      this._clearGraceTimer();
      this.declinedTransferTimestamp = null;
      this.renderer.hideGMTransferModal();
      if (
        onlineGmEntry[0] === currentUid &&
        transferReq &&
        transferReq.active &&
        !transferReq.claimedBy &&
        typeof this.firebaseService.clearGMTransferRequest === 'function'
      ) {
        this.firebaseService.clearGMTransferRequest(code);
      }
      this._notifyClaimedIfChanged(transferReq, currentUid);
      return;
    }

    if (!offlineGmEntry) {
      // GM node completely absent (e.g. explicit Leave Room): eligible immediately
      this._clearGraceTimer();
    } else {
      // GM still registered in members with online === false: wait out grace period before triggering takeover
      const [offUid] = offlineGmEntry;
      if (this.offlineGmUid !== offUid) {
        this._clearGraceTimer();
        this.offlineGmUid = offUid;
        this.offlineGmDetectedAt = Date.now();
      }
      const remaining = this.graceMs - (Date.now() - this.offlineGmDetectedAt);
      if (remaining > 0) {
        this.renderer.hideGMTransferModal();
        if (!this.graceTimer) {
          this.graceTimer = setTimeout(() => {
            this.graceTimer = null;
            if (this._latestSyncArgs) {
              const { code: c, roomData: r, currentUid: u } = this._latestSyncArgs;
              this.syncTransferElection(c, r, u);
            }
          }, remaining + 20);
        }
        return;
      }
    }

    if (activeMembersCount > 0 && !(transferReq && transferReq.active && !transferReq.claimedBy)) {
      this.firebaseService.triggerGMTransfer(code);
    }

    if (transferReq && transferReq.active && !transferReq.claimedBy) {
      if (this.state.role !== 'game_master') {
        const reqTs = transferReq.timestamp ?? 0;
        if (this.declinedTransferTimestamp === reqTs) {
          this.renderer.hideGMTransferModal();
          return;
        }
        this.renderer.showGMTransferModal(
          async () => {
            const claimRes = await this.firebaseService.claimGMRoleWithTransaction(code, currentUid, this.state.playerName);
            if (claimRes && claimRes.claimed) {
              this.state.setRole('game_master');
              this.state.setPlayerName('GM');
              this.state.portfolio = null;
              this.state.isSpectating = false;
              this.declinedTransferTimestamp = null;
              this.renderer.hideGMTransferModal();
              this.renderer.updateControlsVisibility(this.state.role, this.state.playerName, this.state.gameMode);
              if (this.renderer.spectatorToggleBtn) {
                this.renderer.spectatorToggleBtn.style.display = 'block';
              }
              this.renderer.updateSpectatorButtonUI(false);
              this.firebaseService.configureDisconnectCleanup(code, currentUid, true);

              // Refresh Management view immediately upon inheriting GM
              if (this.marketController) {
                await this.marketController.refreshManagementView();
              }

              // Switch tab automatically to Market page as default upon taking over GM
              const tabMarketBtn = document.getElementById('tabMarketBtn');
              if (tabMarketBtn) {
                tabMarketBtn.click();
              }

              this.renderer.showTopToast(t('toast.gmTakeoverTitle'), t('toast.gmTakeoverMsg'), "success");
            } else {
              this.renderer.hideGMTransferModal();
              this.renderer.showTopToast(t('toast.takeoverFailedTitle'), t('toast.takeoverFailedMsg'), "rejected");
            }
          },
          () => {
            this.declinedTransferTimestamp = reqTs;
          }
        );
      }
    } else {
      this.renderer.hideGMTransferModal();
      this._notifyClaimedIfChanged(transferReq, currentUid);
    }
  }

  /**
   * Handles live role transitions between GM and Player when the current member's role changes.
   */
  async handleRoleTransition(code, roomData, currentUid, prevRole, memberData) {
    if (prevRole === 'game_master' && memberData.role === 'player') {
      this.state.isSpectating = false;
      this.renderer.hideKickPlayerModal();
      this.renderer.updateControlsVisibility('player', memberData.displayName, this.state.gameMode);
      if (this.renderer.spectatorToggleBtn) this.renderer.spectatorToggleBtn.style.display = 'none';
      this.renderer.updateSpectatorButtonUI(false);
      this.firebaseService.configureDisconnectCleanup(code, currentUid, false);

      // Show who claimed GM role (from gmTransferRequest) or generic message
      const claimedByName = roomData.gmTransferRequest?.claimedByName;
      const takenByMsg = claimedByName
        ? t('toast.gmRoleTakenBy', { name: claimedByName })
        : t('toast.gmRoleTakenGeneric');
      this.renderer.showTopToast(t('toast.gmRoleTakenTitle'), takenByMsg, "rejected");

      // Notify that portfolio was restored
      this.renderer.showTopToast(t('toast.roleRestoredTitle'), t('toast.roleRestoredMsg', { name: memberData.displayName }), "approved");

      if (this.marketController && !this.marketController._playerNameModalCleanup) {
        setTimeout(() => {
          const prefill = (memberData.displayName && memberData.displayName !== 'GM') ? memberData.displayName : '';
          this.marketController.openPlayerNameModal({
            title: t('modal.editPlayerNameTitle'),
            subtitle: t('modal.editPlayerNameDemotedSubtitle'),
            confirmText: t('modal.saveNameBtn'),
            initialValue: prefill,
            allowClose: false
          });
        }, 300);
      }
    } else if (prevRole === 'player' && memberData.role === 'game_master') {
      this.state.setPlayerName('GM');
      this.renderer.hideGMTransferModal();
      this.renderer.updateControlsVisibility('game_master', 'GM', this.state.gameMode);
      if (this.renderer.spectatorToggleBtn) this.renderer.spectatorToggleBtn.style.display = 'block';
      this.firebaseService.configureDisconnectCleanup(code, currentUid, true);
      if (this.marketController) {
        await this.marketController.refreshManagementView();
      }
      this.renderer.showTopToast(t('toast.gmAssignedTitle'), t('toast.gmAssignedMsg'), "approved");
    } else {
      this.renderer.updateControlsVisibility(this.state.role, this.state.playerName, this.state.gameMode);
    }
  }

  reset() {
    this._clearGraceTimer();
    this.prevGMClaimedBy = null;
    this.declinedTransferTimestamp = null;
    this._latestSyncArgs = null;
  }
}
