import { t } from '../services/I18nService.js';

/**
 * LobbyViewRenderer - Manages Lobby vs Dashboard screen switching,
 * checking spinner indicator, PIN code slot reset, and shake error animation.
 * Adheres to Single Responsibility Principle (SRP).
 */
export class LobbyViewRenderer {
  constructor({
    lobbyScreen,
    pageShell,
    lobbyForm,
    roomCodeInput,
    joinRoomBtn,
    lobbyCheckingIndicator,
    appLoadingOverlay = null,
    appLoadingStatus = null
  }) {
    this.lobbyScreen = lobbyScreen;
    this.pageShell = pageShell;
    this.lobbyForm = lobbyForm;
    this.roomCodeInput = roomCodeInput;
    this.joinRoomBtn = joinRoomBtn;
    this.lobbyCheckingIndicator = lobbyCheckingIndicator;
    this.appLoadingOverlay = appLoadingOverlay || (typeof document !== 'undefined' ? document.getElementById('appLoadingOverlay') : null);
    this.appLoadingStatus = appLoadingStatus || (typeof document !== 'undefined' ? document.getElementById('appLoadingStatus') : null);
    this._hideLoadingTimer = null;
  }

  setAppLoadingStatus(message) {
    const statusEl = this.appLoadingStatus || (typeof document !== 'undefined' ? document.getElementById('appLoadingStatus') : null);
    if (statusEl && typeof message === 'string' && message.trim().length > 0) {
      statusEl.textContent = message;
    }
  }

  showAppLoading(message = null) {
    if (this._hideLoadingTimer) {
      clearTimeout(this._hideLoadingTimer);
      this._hideLoadingTimer = null;
    }
    const overlay = this.appLoadingOverlay || (typeof document !== 'undefined' ? document.getElementById('appLoadingOverlay') : null);
    if (overlay) {
      overlay.style.display = 'flex';
      overlay.classList.remove('is-hidden');
      overlay.setAttribute('aria-hidden', 'false');
      overlay.setAttribute('aria-busy', 'true');
    }
    if (message) {
      this.setAppLoadingStatus(message);
    }
  }

  hideAppLoading(fadeDurationMs = 260) {
    if (this._hideLoadingTimer) {
      clearTimeout(this._hideLoadingTimer);
      this._hideLoadingTimer = null;
    }
    const overlay = this.appLoadingOverlay || (typeof document !== 'undefined' ? document.getElementById('appLoadingOverlay') : null);
    if (!overlay) return;

    overlay.classList.add('is-hidden');
    overlay.setAttribute('aria-busy', 'false');
    overlay.setAttribute('aria-hidden', 'true');

    if (fadeDurationMs <= 0) {
      overlay.style.display = 'none';
      return;
    }

    this._hideLoadingTimer = setTimeout(() => {
      this._hideLoadingTimer = null;
      overlay.style.display = 'none';
    }, fadeDurationMs);
  }

  showLobby(onBeforeShow = null) {
    if (typeof onBeforeShow === 'function') {
      onBeforeShow();
    }
    if (this.lobbyScreen) {
      this.lobbyScreen.style.display = 'flex';
      this.lobbyScreen.removeAttribute('aria-hidden');
    }
    if (this.pageShell) {
      this.pageShell.style.display = 'none';
      this.pageShell.setAttribute('aria-hidden', 'true');
    }
  }

  showDashboard() {
    if (this.lobbyScreen) {
      this.lobbyScreen.style.display = 'none';
      this.lobbyScreen.setAttribute('aria-hidden', 'true');
    }
    if (this.pageShell) {
      this.pageShell.style.display = 'block';
      this.pageShell.removeAttribute('aria-hidden');
    }
  }

  setLobbyChecking(isChecking, customText = null) {
    const form = this.lobbyForm;
    const btn = this.joinRoomBtn;
    const indicator = this.lobbyCheckingIndicator || (typeof document !== 'undefined' ? document.getElementById('lobbyCheckingIndicator') : null);

    if (isChecking) {
      if (form) form.classList.add('is-checking');
      if (btn) {
        btn.disabled = true;
        btn.classList.add('is-checking');
        btn.style.setProperty('visibility', 'hidden', 'important');
      }
      if (indicator) {
        if (customText) {
          const textSpan = indicator.querySelector('.checking-text');
          if (textSpan) textSpan.textContent = customText;
        }
        indicator.style.setProperty('display', 'flex', 'important');
      }
    } else {
      if (form) form.classList.remove('is-checking');
      if (indicator) {
        const textSpan = indicator.querySelector('.checking-text');
        if (textSpan) textSpan.textContent = t('lobby.checking');
        indicator.style.setProperty('display', 'none', 'important');
      }
      if (btn) {
        btn.classList.remove('is-checking');
        btn.style.removeProperty('visibility');
        btn.disabled = false;
      }
    }
  }

  clearRoomCodeSlots() {
    if (this.roomCodeInput) {
      this.roomCodeInput.value = '';
    }
    const slotsContainer = document.getElementById('roomCodeSlots');
    if (slotsContainer) {
      slotsContainer.classList.remove('visible-slots');
      slotsContainer.style.cssText = 'display: none !important; opacity: 0 !important;';
      slotsContainer.querySelectorAll('.code-slot').forEach(slot => {
        slot.textContent = '';
        slot.classList.remove('filled', 'active-focus');
      });
    }
  }

  triggerShakeCodeBox() {
    this.clearRoomCodeSlots();
    if (this.roomCodeInput) {
      this.roomCodeInput.focus();
    }

    const codeBox = document.querySelector('.lobby-code-box');
    if (codeBox && typeof codeBox.animate === 'function') {
      const currentY = getComputedStyle(codeBox).getPropertyValue('--lobby-code-box-y').trim() || '-150px';
      codeBox.animate([
        { transform: `translate3d(0px, ${currentY}, 0)`, filter: 'drop-shadow(0 6px 16px rgba(0,0,0,0.5))' },
        { transform: `translate3d(-35px, ${currentY}, 0)`, filter: 'drop-shadow(0 0 35px #ef4444)' },
        { transform: `translate3d(35px, ${currentY}, 0)`, filter: 'drop-shadow(0 0 40px #f87171)' },
        { transform: `translate3d(-25px, ${currentY}, 0)`, filter: 'drop-shadow(0 0 30px #ef4444)' },
        { transform: `translate3d(25px, ${currentY}, 0)`, filter: 'drop-shadow(0 0 25px #f87171)' },
        { transform: `translate3d(-12px, ${currentY}, 0)`, filter: 'drop-shadow(0 0 20px #ef4444)' },
        { transform: `translate3d(12px, ${currentY}, 0)`, filter: 'drop-shadow(0 0 15px #ef4444)' },
        { transform: `translate3d(0px, ${currentY}, 0)`, filter: 'drop-shadow(0 6px 16px rgba(0,0,0,0.5))' }
      ], {
        duration: 500,
        easing: 'cubic-bezier(0.36, 0.07, 0.19, 0.97)'
      });
    }
  }
}
