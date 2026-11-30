import { PlayerSessionService } from '../services/PlayerSessionService.js';
import { RoomInviteService } from '../services/RoomInviteService.js';
import { LobbyInputHandler } from './lobby/LobbyInputHandler.js';
import { LobbySessionCoordinator } from './lobby/LobbySessionCoordinator.js';
import { RoomSetupService } from './lobby/RoomSetupService.js';
import { LobbyDialogCoordinator } from './lobby/LobbyDialogCoordinator.js';
import { t } from '../services/I18nService.js';
import { GAME_CONFIG } from '../config/gameConfig.js';

/**
 * LobbyController - Manages Game Room Joining, Creation, and Player Role Initialization.
 * Refactored into a high-level facade coordinating input UX, session recovery, room setup, and dialogs.
 * Adheres to Single Responsibility Principle (SRP).
 */
export class LobbyController {
  constructor(state, renderer, firebaseService, sessionLockService = null, playerSessionService = null) {
    this.state = state;
    this.renderer = renderer;
    this.firebaseService = firebaseService;
    this.sessionLockService = sessionLockService;
    this.playerSessionService = playerSessionService || new PlayerSessionService();
    this.isSubmitting = false;

    // Specialized Sub-modules (Extracted in Phases 4 & C)
    this.inputHandler = new LobbyInputHandler(this.renderer, this.playerSessionService);
    this.sessionCoordinator = new LobbySessionCoordinator(this.firebaseService, this.sessionLockService, this.playerSessionService);
    this.roomSetupService = new RoomSetupService(this.state, this.renderer, this.firebaseService, this.sessionLockService, this.playerSessionService);
    this.dialogCoordinator = new LobbyDialogCoordinator(this.renderer, this.firebaseService, this.state, this.playerSessionService);
  }

  /**
   * Binds the Lobby Form submission and input events.
   * @param {Function} onJoinSuccess - Callback invoked when room join/creation succeeds.
   * @param {Object} [options] - Binding options (e.g., deferPrefill).
   */
  bindLobbyEntrance(onJoinSuccess, options = {}) {
    // QR invite (?room=CODE): fill the code before bindInputEvents so the last-room prefill is skipped
    const inviteCode = RoomInviteService.consumeRoomCodeFromUrl();
    if (inviteCode && this.renderer.roomCodeInput) {
      this.renderer.roomCodeInput.value = inviteCode;
    }

    this.inputHandler.bindInputEvents(null, { deferPrefill: Boolean(options.deferPrefill) });

    if (!this.renderer.lobbyForm) return { inviteCode: inviteCode || null };

    const submitRoomCode = async () => {
      if (this.isSubmitting) return;

      const code = this.renderer.roomCodeInput ? this.renderer.roomCodeInput.value.trim().toUpperCase() : '';
      if (!code) {
        if (typeof this.renderer.triggerShakeCodeBox === 'function') {
          this.renderer.triggerShakeCodeBox();
        }
        return;
      }

      this.isSubmitting = true;

      if (typeof this.renderer.setLobbyChecking === 'function') {
        this.renderer.setLobbyChecking(true);
      }

      try {
        const joinResult = await this.joinOrCreateRoom(code);
        if (joinResult && typeof onJoinSuccess === 'function') {
          onJoinSuccess(code);
        }
      } catch (err) {
        if (err && (err.message === 'USER_CANCELLED_WAITING' || err.message === 'USER_RESET_ROOM')) {
          console.log("[Lobby] User cancelled or reset room from waiting screen.");
          return;
        }
        console.error("Lobby join error:", err);
        this.clearLobbyRoomCodeInput();
        this.renderer.showErrorAlert(t('common.error'), err.message || t('alert.lobbyConnectError'));
      } finally {
        this.isSubmitting = false;
        if (typeof this.renderer.setLobbyChecking === 'function') {
          this.renderer.setLobbyChecking(false);
        }
      }
    };

    this.renderer.lobbyForm.addEventListener('submit', (e) => {
      e.preventDefault();
      submitRoomCode();
    });

    // Scanned the GM's QR code: join automatically instead of waiting for the player to press JOIN
    if (inviteCode) {
      this.updateRoomCodeSlots(inviteCode, false);
      submitRoomCode();
    }

    return { inviteCode: inviteCode || null };
  }

  // --- Backward Compatibility Proxies ---
  async prefillLastActiveRoomCode(options = {}) {
    return this.inputHandler.prefillLastActiveRoomCode(options);
  }
  updateRoomCodeSlots(val = '', isFocused = null) {
    this.inputHandler.updateRoomCodeSlots(val, isFocused);
  }

  clearLobbyRoomCodeInput() {
    this.inputHandler.clearLobbyRoomCodeInput();
  }

  withTimeout(promise, timeoutMs, errorMessage) {
    return this.sessionCoordinator.withTimeout(promise, timeoutMs, errorMessage);
  }

  // --- Dialog Coordinator Proxies (Backward Compatibility) ---
  async promptRoleSelection(code) {
    return this.dialogCoordinator.promptRoleSelection(code);
  }

  promptPlayerNameSelection(code, defaultName, existingNames = new Set()) {
    return this.dialogCoordinator.promptPlayerNameSelection(code, defaultName, existingNames);
  }

  async promptGameModeSelection(roomCode, currentUid) {
    return this.dialogCoordinator.promptGameModeSelection(roomCode, currentUid);
  }

  async waitForGameModeSelection(code) {
    return this.dialogCoordinator.waitForGameModeSelection(code);
  }

  async _handleRoomFull(code, maxPlayers) {
    if (typeof this.renderer.showRoomFullModal !== 'function') {
      this.renderer.showErrorAlert(t('lobby.roomFullTitle'), t('lobby.roomFullDefault'));
      return;
    }

    const action = await this.renderer.showRoomFullModal(
      t('lobby.roomFullLimit', { max: maxPlayers || GAME_CONFIG.DEFAULT_MAX_PLAYERS })
    );
    if (action !== 'reset' || !code) return;

    const confirmed = await this.renderer.showConfirmAlert(
      t('alert.resetRoomConfirmTitle'),
      t('alert.resetRoomConfirmMsg'),
      t('lobby.resetRoom'),
      t('common.cancel')
    );
    if (!confirmed || !confirmed.isConfirmed) return;

    const resetStocks = this.state && typeof this.state.getResetStocks === 'function'
      ? this.state.getResetStocks()
      : null;
    await this.firebaseService.resetRoomWithKickAll(code, resetStocks);
    await this.firebaseService.deleteRoomData(code);
    if (this.playerSessionService) {
      this.playerSessionService.clearRoomSession(code);
    }
    this.renderer.showTopToast(t('toast.roomResetTitle'), t('toast.roomResetMsg'), 'approved', 5000);
  }

  async joinOrCreateRoom(code) {
    // 0. Reset local state before any new room entrance
    this.state.reset();

    // 1. Inspect room and session in Firebase
    const sessionInfo = await this.sessionCoordinator.inspectRoomAndSession(code);
    if (!sessionInfo.isAllowed) {
      this.clearLobbyRoomCodeInput();
      if (sessionInfo.reason === 'ROOM_RESET') {
        this.renderer.showErrorAlert(
          t('alert.roomResetTitle'),
          sessionInfo.message || t('alert.roomResetMsg')
        );
      } else if (sessionInfo.reason === 'GM_KICKED') {
        this.renderer.showErrorAlert(
          t('alert.kickedTitle'),
          sessionInfo.message || t('alert.kickedMsg')
        );
      } else if (sessionInfo.reason === 'SERVER_FULL') {
        this.renderer.showErrorAlert(
          t('common.notice'),
          sessionInfo.message || t('alert.serverFullMsg')
        );
      } else if (sessionInfo.reason === 'ROOM_FULL') {
        await this._handleRoomFull(code, sessionInfo.maxPlayers);
      } else {
        if (typeof this.renderer.triggerShakeCodeBox === 'function') {
          this.renderer.triggerShakeCodeBox();
        }
        if (typeof this.renderer.showInvalidRoomModal === 'function') {
          await this.renderer.showInvalidRoomModal(code);
        }
      }
      this.clearLobbyRoomCodeInput();
      return false;
    }

    const {
      clientIp,
      roomExists,
      roomData,
      user,
      members,
      hasActiveGM,
      sessionToken,
      savedMember,
      maxPlayers
    } = sessionInfo;

    let role = null;
    let displayName = null;
    let restoredPortfolio = null;
    let restoredBackupProfile = null;
    let isRestoredPlayer = false;

    // 2. Resolve Role & Player Name
    const existingMemberByToken = sessionToken 
      ? Object.values(members || {}).find(m => m && m.sessionToken === sessionToken) 
      : null;
    const isReturningGM = Boolean(
      (members[user.uid] && members[user.uid].role === 'game_master') ||
      (existingMemberByToken && existingMemberByToken.role === 'game_master') ||
      (savedMember && savedMember.role === 'game_master' && !hasActiveGM)
    );
    const isReturningPlayer = !isReturningGM && (
      (savedMember && savedMember.role === 'player') ||
      (members[user.uid] && members[user.uid].role === 'player') ||
      (existingMemberByToken && existingMemberByToken.role === 'player')
    );

    if (isReturningGM) {
      role = 'game_master';
      displayName = 'GM';
      const sourceGM = (members[user.uid] && members[user.uid].role === 'game_master')
        ? members[user.uid]
        : (existingMemberByToken || savedMember);
      restoredBackupProfile = sourceGM?.backupPlayerProfile || null;
    } else if (isReturningPlayer) {
      role = 'player';
      const sourceMember = (members[user.uid] && members[user.uid].role === 'player')
        ? members[user.uid]
        : (existingMemberByToken || savedMember);
      displayName = sourceMember.displayName || 'Player';
      restoredPortfolio = sourceMember.portfolio || { cash: 20000 };
      restoredBackupProfile = sourceMember.backupPlayerProfile || null;
      isRestoredPlayer = true;
    } else if (!hasActiveGM) {
      role = await this.promptRoleSelection(code);
      if (!role) return false;

      if (role === 'game_master') {
        displayName = 'GM';
        const prevPlayerProfile = (savedMember && savedMember.portfolio)
          ? savedMember
          : (members[user.uid] && members[user.uid].portfolio ? members[user.uid] : null);
        if (prevPlayerProfile) {
          restoredBackupProfile = {
            displayName: prevPlayerProfile.displayName || 'Player',
            portfolio: prevPlayerProfile.portfolio
          };
        }
      } else {
        const existingNames = new Set(
          Object.values(members || {})
            .filter(m => m && m.role === 'player' && m.displayName)
            .map(m => m.displayName)
        );
        let nextIndex = 1;
        while (existingNames.has(`Player_${nextIndex}`)) {
          nextIndex++;
        }
        const defaultName = `Player_${nextIndex}`;
        displayName = await this.promptPlayerNameSelection(code, defaultName, existingNames);
        if (!displayName) return false;
      }
    } else {
      role = 'player';
      const existingNames = new Set(
        Object.values(members || {})
          .filter(m => m && m.role === 'player' && m.displayName)
          .map(m => m.displayName)
      );
      let nextIndex = 1;
      while (existingNames.has(`Player_${nextIndex}`)) {
        nextIndex++;
      }
      const defaultName = `Player_${nextIndex}`;
      displayName = await this.promptPlayerNameSelection(code, defaultName, existingNames);
      if (!displayName) return false;
    }

    // 3. Setup or Join Room via RoomSetupService
    const setupResult = await this.roomSetupService.setupOrJoinRoom({
      code,
      role,
      displayName,
      restoredPortfolio,
      restoredBackupProfile,
      sessionToken,
      clientIp,
      roomExists,
      roomData,
      members,
      maxPlayers,
      user
    });

    if (!setupResult) return false;
    if (setupResult.roomFull) {
      await this._handleRoomFull(code, setupResult.maxPlayers);
      this.clearLobbyRoomCodeInput();
      return false;
    }
    const { finalRole, finalDisplayName } = setupResult;

    if (isRestoredPlayer) {
      this.renderer.showTopToast(t('toast.dataRestoredTitle'), t('toast.dataRestoredMsg', { name: finalDisplayName }), "success");
    }

    // 4. Game Mode Selection (Now GM is registered in Firebase)
    const freshSnap = await this.firebaseService.getRoomStateSnapshot(code);
    const freshRoomData = freshSnap && freshSnap.exists() ? freshSnap.val() : null;
    let gameMode = (freshRoomData && freshRoomData.roomSettings && freshRoomData.roomSettings.gameMode) ? freshRoomData.roomSettings.gameMode : null;

    if (!gameMode) {
      if (finalRole === 'game_master') {
        try {
          gameMode = await this.promptGameModeSelection(code, user.uid);
          if (!gameMode) gameMode = 'advance';
          await this.firebaseService.setRoomGameMode(code, gameMode);
        } catch (err) {
          if (err && err.message === 'GM_CANCELLED_GAME_MODE') {
            this.renderer.showLobby();
            return false;
          }
          throw err;
        }
      } else {
        try {
          gameMode = await this.waitForGameModeSelection(code);
        } catch (err) {
          if (err && (err.message === 'USER_CANCELLED_WAITING' || err.message === 'USER_RESET_ROOM')) {
            this.renderer.showLobby();
            return false;
          }
          throw err;
        }
      }
    }

    this.state.setGameMode(gameMode);
    this.state.setRoomCode(code);
    if (typeof window !== 'undefined' && window.history) {
      window.history.pushState({ page: 'in_game' }, '');
    }

    // 5. Register session lock and cleanup listeners
    await this.roomSetupService.registerSessionLock(code, user.uid);
    this.roomSetupService.configureDisconnectCleanup(code, user.uid, finalRole === 'game_master');
    await this.roomSetupService.syncLateJoinerBoard(code);

    // 6. Transition screens and activate UI state
    this.renderer.showDashboard();
    
    if (this.renderer.roleController) {
      this.renderer.roleController.style.display = 'flex';
    }
    if (this.renderer.spectatorToggleBtn) {
      this.renderer.spectatorToggleBtn.style.display = (this.state.role === 'game_master') ? 'block' : 'none';
    }
    this.state.isSpectating = false;
    this.renderer.updateSpectatorButtonUI(false);
    
    this.renderer.updateControlsVisibility(this.state.role, finalDisplayName, this.state.gameMode);
    this.renderer.updateRoomCodeDisplay(code);

    const stats = this.state.getPortfolioStats();
    this.renderer.updatePortfolioUI(stats, this.state.portfolio, this.state.boardStocks, this.state.pendingOrders, user.uid);
    return true;
  }
}
