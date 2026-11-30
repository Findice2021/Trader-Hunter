import { t } from './I18nService.js';

/**
 * AppLifecycleService - Handles window security, accidental reload/exit protection,
 * and page lifecycle re-verification (visibilitychange, focus, pageshow / BFCache).
 * Adheres to Single Responsibility Principle (SRP).
 */
export class AppLifecycleService {
  constructor({ state, renderer, firebaseService, playerSessionService, onEvicted, onRoomExpired, onResync = null, onLeaveRoom = null }) {
    this.state = state;
    this.renderer = renderer;
    this.firebaseService = firebaseService;
    this.playerSessionService = playerSessionService;
    this.onEvicted = onEvicted;
    this.onRoomExpired = onRoomExpired;
    this.onResync = onResync;
    this.onLeaveRoom = onLeaveRoom;
    this._isReverifying = false;
  }

  /**
   * Prevents accidental navigation, reload shortcuts, and browser back actions.
   */
  bindGlobalProtectionEvents() {
    if (typeof window === 'undefined') return;

    // 1. Prevent accidental reload via keyboard shortcuts (F5, Ctrl+R, Cmd+R)
    window.addEventListener('keydown', async (e) => {
      if ((e.key === 'F5') || ((e.ctrlKey || e.metaKey) && (e.key === 'r' || e.key === 'R'))) {
        if (this.state.roomCode) {
          e.preventDefault();
          const result = await this.renderer.showConfirmAlert(
            t('alert.reloadConfirmTitle'),
            t('alert.reloadConfirmMsg'),
            t('alert.reloadConfirmBtn'),
            t('common.cancel')
          );
          if (result && result.isConfirmed) {
            window.location.reload();
          }
        }
      }
    });

    // 2. Prevent accidental reload / tab close via browser controls
    window.addEventListener('beforeunload', (e) => {
      if (this.state.roomCode) {
        e.preventDefault();
        e.returnValue = '';
      }
    });

    // 3. Prevent mobile back button / swipe back gesture navigation
    window.addEventListener('popstate', async () => {
      if (this.state.roomCode) {
        window.history.pushState({ page: 'in_game' }, '');
        const res = await this.renderer.showConfirmAlert(
          t('alert.backLeaveTitle'),
          t('alert.backLeaveMsg'),
          t('alert.backLeaveConfirmBtn'),
          t('alert.backLeaveCancelBtn')
        );
        if (res && res.isConfirmed) {
          if (typeof this.onLeaveRoom === 'function') {
            await this.onLeaveRoom();
          } else {
            const leaveBtn = document.getElementById('leaveRoomBtn');
            if (leaveBtn) {
              leaveBtn.click();
            }
          }
        }
      }
    });
  }

  /**
   * Re-verifies room membership and state when the user returns to the tab or app.
   */
  bindLifecycleReverificationEvents() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const handleReverify = async () => {
      const code = this.state.roomCode;
      if (!code || this._isReverifying) return;
      this._isReverifying = true;

      try {
        // 1. Ensure Firebase connection is re-established immediately for both GM and Player after iOS sleep/app switch
        if (typeof this.firebaseService.ensureConnection === 'function') {
          this.firebaseService.ensureConnection();
        }

        let user = this.firebaseService.getCurrentUser();
        if (!user) {
          // Allow brief moment for auth token re-establishment after waking from device sleep
          await new Promise(r => setTimeout(r, 350));
          user = this.firebaseService.getCurrentUser();
        }
        const currentUid = user ? user.uid : null;

        const snap = await this.firebaseService.getRoomStateSnapshot(code);
        if (!snap || !snap.exists()) {
          // Room was deleted or wiped
          if (typeof this.onRoomExpired === 'function') {
            this.onRoomExpired();
          }
          return;
        }

        const roomData = snap.val() || {};
        const isReset = Boolean(roomData.isReset || roomData.status === 'RESET');
        const isKicked = Boolean(currentUid && roomData.kickedMembers && roomData.kickedMembers[currentUid]);
        const members = roomData.members || {};
        const isNotInMembers = currentUid ? !members[currentUid] : false;

        if (this.state.role === 'game_master') {
          if (isReset || isNotInMembers) {
            if (typeof this.onEvicted === 'function') {
              this.onEvicted({ isReset, isKicked: false, kickReason: isReset ? 'ROOM_RESET' : null, isNotInMembers, code, currentUid });
            }
            return;
          }
          if (currentUid && members[currentUid]) {
            const memberData = members[currentUid];
            if (memberData.online === false) {
              await this.firebaseService.setMemberOnlineStatus(code, currentUid, true);
            }
            if (
              memberData.role === 'game_master' &&
              roomData.gmTransferRequest?.active &&
              !roomData.gmTransferRequest?.claimedBy &&
              typeof this.firebaseService.clearGMTransferRequest === 'function'
            ) {
              await this.firebaseService.clearGMTransferRequest(code);
            }
          }
          return;
        }

        if (this.state.role !== 'player') return;

        if (isReset || isKicked || isNotInMembers) {
          const kickReason = isKicked ? roomData.kickedMembers[currentUid]?.reason : (isReset ? 'ROOM_RESET' : null);
          if (typeof this.onEvicted === 'function') {
            this.onEvicted({ isReset, isKicked, kickReason, isNotInMembers, code, currentUid });
          }
          return;
        }

        // Active player returned: mark online and resync real-time data
        if (currentUid && members[currentUid]) {
          const memberData = members[currentUid];
          if (memberData.online === false) {
            await this.firebaseService.setMemberOnlineStatus(code, currentUid, true);
          }

          // Update state portfolio from the latest snapshot
          this.state.updatePortfolioFromMemberData(memberData);

          // Invoke dedicated onResync handler to update UI and board state
          if (typeof this.onResync === 'function') {
            await this.onResync(roomData, memberData);
          }
        }
      } catch (e) {
        console.warn("[AppLifecycleService] Error during lifecycle room re-verification:", e);
      } finally {
        this._isReverifying = false;
      }
    };

    // 1. Tab visibility changes (waking up from device sleep / switching back from another tab or app)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        handleReverify();
      }
    });

    // 2. Window focus (switching back from another application or desktop window)
    window.addEventListener('focus', () => {
      handleReverify();
    });

    // 3. Page restored from BFCache (Back-Forward Cache)
    window.addEventListener('pageshow', (e) => {
      if (e.persisted || document.visibilityState === 'visible') {
        handleReverify();
      }
    });
  }
}
