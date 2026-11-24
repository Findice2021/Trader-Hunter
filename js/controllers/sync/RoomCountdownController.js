/**
 * RoomCountdownController - Manages the 3-hour room expiration timestamp,
 * live countdown badge UI, and automatic room expiry cleanup.
 * Adheres to Single Responsibility Principle (SRP).
 */
import { GAME_CONFIG } from '../../config/gameConfig.js';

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

  /**
   * Ensures room expiration is initialized (by GM) and starts the countdown UI.
   */
  syncExpiration(code, roomData) {
    if (!roomData.expiresAt) {
      if (this.state.role === 'game_master') {
        const expiresAt = Date.now() + GAME_CONFIG.ROOM_TTL_MS;
        this.roomExpiresAt = expiresAt;
        this.firebaseService.updateRoom(code, { expiresAt });
      }
    } else {
      this.roomExpiresAt = roomData.expiresAt;
      this.startRoomCountdownTimer(roomData.expiresAt);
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
      const remainingMs = expiresAt - Date.now();
      if (remainingMs <= 0) {
        this.handleRoomExpired();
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
    if (this.marketController) {
      this.marketController.unsubscribeAll();
    }

    const isExplicitReset = this.roomExpiresAt && Date.now() < this.roomExpiresAt;
    const title = customTitle || (isExplicitReset ? "ROOM RESET" : "SESSION EXPIRED");
    const message = customMessage || (isExplicitReset
      ? "ห้องเกมนี้ถูกรีเซ็ตข้อมูลทั้งหมดโดย GM ระบบกำลังนำท่านกลับสู่หน้าล็อบบี้..."
      : "The 3-hour room session limit has expired. Returning to lobby...");

    // 1. Display Modal Alert without OK button with 3.5s auto dismiss
    this.renderer.showAutoDismissModal(title, message, 3500);

    // 2. Wait for 3.5 seconds
    await new Promise(resolve => setTimeout(resolve, 3500));

    // 3. Purge room data, reset state, and return to lobby
    if (roomCode) {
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
