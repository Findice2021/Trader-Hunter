/**
 * RoomEvictionHandler - Handles room reset, player kick, and membership eviction flows,
 * cleanly resetting UI modals, realtime listeners, local session state, and returning to the lobby.
 * Adheres to Single Responsibility Principle (SRP).
 */
export class RoomEvictionHandler {
  constructor({ state, renderer, firebaseService, playerSessionService, marketController }) {
    this.state = state;
    this.renderer = renderer;
    this.firebaseService = firebaseService;
    this.playerSessionService = playerSessionService;
    this.marketController = marketController;
  }

  /**
   * Checks if the current client has been reset, kicked, or evicted from the room.
   * Returns true if eviction was handled (caller should stop further sync processing).
   */
  handleIfEvicted(code, roomData, currentUid) {
    if (!roomData) return false;

    // 1. Check if room was reset: Kick all participants to lobby & suppress GM takeover modal
    if (roomData.isReset || roomData.status === 'RESET') {
      if (this.state.role === 'game_master') {
        return true; // GM has their own dedicated completion alert in MarketBoardController
      }
      this._evictToLobby(code, {
        hideKickModal: false,
        title: "ห้องเกมได้รับการรีเซ็ต",
        message: "ห้องเกมนี้ถูกรีเซ็ตข้อมูลทั้งหมดโดย GM ระบบได้นำผู้เล่นทุกคนกลับสู่หน้าล็อบบี้แล้ว"
      });
      return true;
    }

    // 2. Check if this player was kicked by GM or evicted by room reset
    if (roomData.kickedMembers && roomData.kickedMembers[currentUid]) {
      const kickReason = roomData.kickedMembers[currentUid].reason;
      this.firebaseService.clearKickedMember(code, currentUid).catch(() => {});

      if (kickReason === 'ROOM_RESET') {
        this._evictToLobby(code, {
          hideKickModal: true,
          title: "ห้องเกมได้รับการรีเซ็ต",
          message: "ห้องเกมนี้ถูกรีเซ็ตข้อมูลทั้งหมดโดย GM ระบบได้นำผู้เล่นทุกคนกลับสู่หน้าล็อบบี้แล้ว"
        });
      } else {
        this._evictToLobby(code, {
          hideKickModal: true,
          title: "ถูกให้ออกจากห้อง",
          message: "คุณถูกผู้ดูแลห้อง (GM) บังคับให้ออกจากห้องเกม และข้อมูลการเล่นทั้งหมดของคุณถูกรีเซ็ตเรียบร้อยแล้ว"
        });
      }
      return true;
    }

    // 3. Check if player is no longer registered as a member in the room (evicted by reset or room restart)
    if (this.state.role === 'player') {
      const members = roomData.members || {};
      if (!members[currentUid]) {
        this._evictToLobby(code, {
          hideKickModal: true,
          title: "ห้องเกมได้รับการรีเซ็ต",
          message: "ห้องเกมนี้ถูกรีเซ็ตข้อมูลทั้งหมดโดย GM ระบบได้นำคุณกลับสู่หน้าล็อบบี้แล้ว"
        });
        return true;
      }
    }

    return false;
  }

  _evictToLobby(code, { hideKickModal, title, message }) {
    this.renderer.hideGMTransferModal();
    if (hideKickModal) {
      this.renderer.hideKickPlayerModal();
    }
    this.renderer.hidePlayerNameModal();
    if (this.marketController) {
      this.marketController.unsubscribeAll();
    }
    if (this.playerSessionService && code) {
      this.playerSessionService.clearRoomSession(code);
    }
    this.state.reset();
    this.renderer.showLobby();
    this.renderer.showErrorAlert(title, message);
  }
}
