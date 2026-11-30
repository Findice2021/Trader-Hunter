/**
 * RoomCountdownController - Manages the 3-hour room expiration timestamp,
 * live countdown badge UI, and automatic room expiry cleanup.
 * Adheres to Single Responsibility Principle (SRP).
 */
import { GAME_CONFIG } from '../../config/gameConfig.js';
import { t } from '../../services/I18nService.js';

export class RoomCountdownController {
  constructor({ state, renderer, firebaseService, playerSessionService, marketController }) {
    this.state = state;
    this.renderer = renderer;
    this.firebaseService = firebaseService;
    this.playerSessionService = playerSessionService;
    this.marketController = marketController;

    this.roomTimerInterval = null;
    this.roomExpiresAt = null;
    this.isHandlingExpiry = false;
  }

  _getNow() {
    return typeof this.firebaseService?.getServerNow === 'function'
      ? this.firebaseService.getServerNow()
      : Date.now();
  }

  _isTimeSynced() {
    return typeof this.firebaseService?.isServerTimeSynced === 'function'
      ? this.firebaseService.isServerTimeSynced()
      : true;
  }

  /**
   * Ensures room expiration is initialized (by GM) and starts the countdown UI.
   */
  syncExpiration(code, roomData) {
    if (!roomData.expiresAt) {
      if (this.state.role === 'game_master') {
        const expiresAt = this._getNow() + GAME_CONFIG.ROOM_TTL_MS;
        this.roomExpiresAt = expiresAt;
        this.firebaseService.updateRoom(code, { expiresAt });
      }
    } else {
      const changed = this.roomExpiresAt !== roomData.expiresAt;
      this.roomExpiresAt = roomData.expiresAt;
      if (changed || !this.roomTimerInterval) {
        this.startRoomCountdownTimer(roomData.expiresAt);
      }
    }
  }

  /**
   * Starts room expiration countdown timer.
   */
  startRoomCountdownTimer(expiresAt) {
    if (typeof document === 'undefined') return;

    const badge = document.getElementById('roomCountdownBadge');
    const timerText = document.getElementById('roomCountdownTimerText');
    const icon = document.getElementById('roomCountdownIcon');
    if (!badge || !timerText) return;

    badge.style.display = 'block';

    const updateTimer = () => {
      const remainingMs = expiresAt - this._getNow();
      if (remainingMs <= 0) {
        if (this._isTimeSynced()) {
          this.handleRoomExpired();
          return;
        }
        // Wait for server clock sync before declaring expiration on skewed local clocks
        timerText.textContent = '00:00:00';
        timerText.style.color = '#ff453a';
        if (icon) icon.style.color = '#ff453a';
        return;
      }

      const totalSecs = Math.floor(remainingMs / 1000);
      const hours = String(Math.floor(totalSecs / 3600)).padStart(2, '0');
      const mins = String(Math.floor((totalSecs % 3600) / 60)).padStart(2, '0');
      const secs = String(totalSecs % 60).padStart(2, '0');

      timerText.textContent = `${hours}:${mins}:${secs}`;

      if (remainingMs < 10 * 60 * 1000) {
        timerText.style.color = '#ff453a';
        if (icon) icon.style.color = '#ff453a';
      } else {
        timerText.style.color = '#f3f4f6';
        if (icon) icon.style.color = '#34d399';
      }
    };

    updateTimer();
    if (this.roomTimerInterval) clearInterval(this.roomTimerInterval);
    this.roomTimerInterval = setInterval(updateTimer, 1000);
  }

  /**
   * Handles room expiration / timeout cleanup.
   */
  async handleRoomExpired(customTitle = null, customMessage = null) {
    if (this.isHandlingExpiry) return;
    this.isHandlingExpiry = true;

    if (this.roomTimerInterval) {
      clearInterval(this.roomTimerInterval);
      this.roomTimerInterval = null;
    }

    if (typeof document !== 'undefined') {
      const badge = document.getElementById('roomCountdownBadge');
      if (badge) badge.style.display = 'none';
    }

    const roomCode = this.state.roomCode;
    const roleAtExpiry = this.state.role;
    const now = this._getNow();
    const isTimeSynced = this._isTimeSynced();

    if (this.marketController) {
      this.marketController.unsubscribeAll();
    }

    const isExplicitReset = this.roomExpiresAt && now < this.roomExpiresAt;
    const title = customTitle || (isExplicitReset ? t('alert.roomResetToastTitle') : t('alert.sessionExpiredTitle'));
    const message = customMessage || (isExplicitReset
      ? t('alert.roomResetCountdownMsg')
      : t('alert.sessionExpiredMsg'));

    // 1. Display Modal Alert without OK button with 3.5s auto dismiss
    this.renderer.showAutoDismissModal(title, message, 3500);

    // 2. Wait for 3.5 seconds
    await new Promise(resolve => setTimeout(resolve, 3500));

    // 3. Purge room data only when GM or server time confirms true expiration
    const isServerExpired = Boolean(isTimeSynced && this.roomExpiresAt && this._getNow() >= this.roomExpiresAt);
    if (roomCode && (roleAtExpiry === 'game_master' || isServerExpired)) {
      try {
        await this.firebaseService.deleteRoomData(roomCode);
      } catch (e) {
        console.error("[RoomCountdownController] Failed to delete room on expiry:", e);
      }
    }

    if (this.playerSessionService && roomCode) {
      this.playerSessionService.clearRoomSession(roomCode);
    }

    this.state.reset();
    this.renderer.showLobby();

    this.isHandlingExpiry = false;
  }

  stop() {
    if (this.roomTimerInterval) {
      clearInterval(this.roomTimerInterval);
      this.roomTimerInterval = null;
    }
    if (typeof document !== 'undefined') {
      const badge = document.getElementById('roomCountdownBadge');
      if (badge) badge.style.display = 'none';
    }
  }
}
