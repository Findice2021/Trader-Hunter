/**
 * GMTransferSyncHandler - Handles realtime GM disconnect takeover elections
 * and live role transitions between Game Master and Player.
 * Adheres to Single Responsibility Principle (SRP).
 */
export class GMTransferSyncHandler {
  constructor({ state, renderer, firebaseService, marketController }) {
    this.state = state;
    this.renderer = renderer;
    this.firebaseService = firebaseService;
    this.marketController = marketController;
    this.prevGMClaimedBy = null;
  }

  /**
   * Monitors GM online presence and drives the GM takeover election modal.
   */
  syncTransferElection(code, roomData, currentUid) {
    const members = roomData.members || {};
    const hasGM = Object.values(members).some(m => m && m.role === 'game_master' && m.online !== false);
    const transferReq = roomData.gmTransferRequest;
    const isResetState = Boolean(roomData.isReset || roomData.status === 'RESET');
    const activeMembersCount = Object.values(members).filter(m => m && m.online !== false).length;

    if (!isResetState && !hasGM && activeMembersCount > 0 && (!transferReq || (!transferReq.active && !transferReq.claimedBy))) {
      this.firebaseService.triggerGMTransfer(code);
    }

    if (!isResetState && !hasGM && transferReq && transferReq.active && !transferReq.claimedBy) {
      if (this.state.role !== 'game_master') {
        this.renderer.showGMTransferModal(
          async () => {
            const claimRes = await this.firebaseService.claimGMRoleWithTransaction(code, currentUid, this.state.playerName);
            if (claimRes && claimRes.claimed) {
              this.state.setRole('game_master');
              this.state.portfolio = null;
              this.state.isSpectating = false;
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

              this.renderer.showTopToast("GM TAKEOVER SUCCESS", "คุณได้สวมบทบาทเป็นผู้ควบคุมเกม (GM) คนใหม่แล้ว!", "success");
            } else {
              this.renderer.hideGMTransferModal();
              this.renderer.showTopToast("TAKEOVER FAILED", "ผู้เล่นคนอื่นได้ทำการสวมบทบาทเป็น GM ไปก่อนแล้ว!", "rejected");
            }
          },
          () => {
            // Declined by user
          }
        );
      }
    } else {
      this.renderer.hideGMTransferModal();
      if (transferReq && transferReq.claimedBy && transferReq.claimedBy !== this.prevGMClaimedBy) {
        this.prevGMClaimedBy = transferReq.claimedBy;
        if (transferReq.claimedBy !== currentUid) {
          const claimedName = transferReq.claimedByName || 'Player';
          this.renderer.showTopToast("NEW GM ELECTED", `${claimedName} ได้ทำการสวมบทบาทเป็น GM คนใหม่แล้ว!`, "approved");
        }
      }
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
        ? `ผู้เล่น "${claimedByName}" ได้อ้างสิทธิ์ตำแหน่ง GM แทนคุณแล้ว`
        : 'ตำแหน่ง GM ของคุณถูกโอนให้ผู้เล่นคนอื่นแล้ว';
      this.renderer.showTopToast("GM ROLE TAKEN", takenByMsg, "rejected");

      // Notify that portfolio was restored
      this.renderer.showTopToast("ROLE RESTORED", `คุณได้กลับสู่บทบาทผู้เล่น (${memberData.displayName}) และข้อมูลพอร์ตเดิมได้รับการกู้คืนแล้ว`, "approved");

      if (this.marketController && !this.marketController._playerNameModalCleanup) {
        setTimeout(() => {
          const prefill = (memberData.displayName && memberData.displayName !== 'GM') ? memberData.displayName : '';
          this.marketController.openPlayerNameModal({
            title: "แก้ไขชื่อผู้เล่น",
            subtitle: "คุณได้เปลี่ยนบทบาทเป็นผู้เล่นแล้ว โปรดระบุชื่อที่ต้องการใช้แสดงในห้องเกม (1 - 20 ตัวอักษร)",
            confirmText: "บันทึกชื่อ",
            initialValue: prefill,
            allowClose: false
          });
        }, 300);
      }
    } else if (prevRole === 'player' && memberData.role === 'game_master') {
      this.renderer.updateControlsVisibility('game_master', 'GM', this.state.gameMode);
      if (this.renderer.spectatorToggleBtn) this.renderer.spectatorToggleBtn.style.display = 'block';
      this.firebaseService.configureDisconnectCleanup(code, currentUid, true);
      if (this.marketController) {
        await this.marketController.refreshManagementView();
      }
      this.renderer.showTopToast("GM ASSIGNED", "คุณได้รับการส่งมอบตำแหน่งเป็นผู้ควบคุมเกม (GM) เรียบร้อยแล้ว!", "approved");
    } else {
      this.renderer.updateControlsVisibility(this.state.role, this.state.playerName, this.state.gameMode);
    }
  }

  reset() {
    this.prevGMClaimedBy = null;
  }
}
