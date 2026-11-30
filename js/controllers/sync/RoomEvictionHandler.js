/**
 * RoomEvictionHandler - Handles room reset, player kick, and membership eviction flows,
 * cleanly resetting UI modals, realtime listeners, local session state, and returning to the lobby.
 * Adheres to Single Responsibility Principle (SRP).
 */
import { t } from '../../services/I18nService.js';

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
        title: t('alert.roomResetTitle'),
        message: t('alert.roomResetMsg')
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
          title: t('alert.roomResetTitle'),
          message: t('alert.roomResetMsg')
        });
      } else {
        this._evictToLobby(code, {
          hideKickModal: true,
          title: t('alert.kickedTitle'),
          message: t('alert.kickedMsg')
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
          title: t('alert.roomResetTitle'),
          message: t('alert.roomResetSingleMsg')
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
