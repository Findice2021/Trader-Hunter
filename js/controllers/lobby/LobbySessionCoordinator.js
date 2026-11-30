/**
 * LobbySessionCoordinator - Manages room validity verification, stale room purging,
 * client IP detection, and returning player session recovery.
 * Adheres to Single Responsibility Principle (SRP).
 */
import { withTimeout } from '../../utils/asyncUtils.js';
import { NETWORK_TIMEOUTS } from '../../config/apiConfig.js';
import { GAME_CONFIG } from '../../config/gameConfig.js';
import { t } from '../../services/I18nService.js';

export class LobbySessionCoordinator {
  constructor(firebaseService, sessionLockService = null, playerSessionService = null) {
    this.firebaseService = firebaseService;
    this.sessionLockService = sessionLockService;
    this.playerSessionService = playerSessionService;
  }

  withTimeout(promise, timeoutMs, errorMessage) {
    return withTimeout(promise, timeoutMs, errorMessage);
  }

  /**
   * Inspects room existence, stale state, and player session token in Firebase.
   */
  async inspectRoomAndSession(code) {
    // 1. Verify if room is permitted in Firestore
    const isAllowed = await this.withTimeout(
      this.firebaseService.checkRoomExists(code),
      NETWORK_TIMEOUTS.FIRESTORE_MS,
      t('alert.firestoreTimeout')
    );

    if (!isAllowed) {
      return { isAllowed: false };
    }

    const now = typeof this.firebaseService?.getServerNow === 'function'
      ? this.firebaseService.getServerNow()
      : Date.now();
    const isTimeSynced = typeof this.firebaseService?.isServerTimeSynced === 'function'
      ? this.firebaseService.isServerTimeSynced()
      : true;

    // 2. Detect Client Public IP for access tracking
    let clientIp = 'unknown';
    if (this.sessionLockService) {
      try {
        clientIp = (await this.sessionLockService.fetchPublicIp()) || 'unknown';
      } catch (e) {
        console.warn("[LobbySessionCoordinator] Failed to fetch public IP:", e);
      }
    }

    // 3. Fetch room status & inspect stale/expired state from Firebase Realtime Database
    let roomExists = false;
    let roomData = null;

    const roomSnapshot = await this.withTimeout(
      this.firebaseService.getRoomStateSnapshot(code),
      NETWORK_TIMEOUTS.RTDB_MS,
      t('alert.rtdbTimeout')
    );

    let user = this.firebaseService.getCurrentUser();
    if (!user) {
      await this.firebaseService.init();
      user = this.firebaseService.getCurrentUser();
    }

    if (roomSnapshot && roomSnapshot.exists()) {
      roomData = roomSnapshot.val();
      const members = roomData.members || {};
      const memberUids = Object.keys(members);
      const expiresAt = roomData.expiresAt;
      const isExpired = Boolean(isTimeSynced && expiresAt && expiresAt <= now);
      const isEnded = Boolean(roomData.isEnd);
      const isReset = Boolean(roomData.isReset || roomData.status === 'RESET');
      const hasNoMembers = memberUids.length === 0;

      // Safe Purge: If room was reset, or has 0 members and is expired/ended
      if (isReset || (hasNoMembers && (isExpired || isEnded))) {
        await this.firebaseService.deleteRoomData(code);
        if (this.playerSessionService) {
          this.playerSessionService.clearRoomSession(code);
        }
        roomExists = false;
        roomData = null;
      } else {
        // Room has active players - preserve it!
        roomExists = true;
      }

      // Check if user was individually kicked from an active room session
      if (roomExists && roomData) {
        const isKicked = Boolean(user && roomData.kickedMembers && roomData.kickedMembers[user.uid]);
        if (isKicked) {
          if (this.playerSessionService) {
            this.playerSessionService.clearRoomSession(code);
          }
          const kickReason = roomData.kickedMembers[user.uid]?.reason || 'KICKED';
          return {
            isAllowed: false,
            reason: kickReason,
            message: t('alert.kickedMsg'),
            roomExists: true
          };
        }
      }
    }

    const members = roomData ? (roomData.members || {}) : {};
    const memberUids = Object.keys(members);
    const maxPlayers = (roomData && roomData.roomSettings && roomData.roomSettings.maxPlayers) ? roomData.roomSettings.maxPlayers : GAME_CONFIG.DEFAULT_MAX_PLAYERS;

    // Check persistent session token for returning player recovery
    const sessionToken = this.playerSessionService ? this.playerSessionService.getOrCreateSessionToken(code) : null;
    const savedMember = (roomExists && roomData && roomData.savedMembers && sessionToken) ? roomData.savedMembers[sessionToken] : null;

    // Server-Side Verification: If room does not exist, or room exists but session token is not recognized on server and player UID is not in members:
    if (!roomExists || (sessionToken && !savedMember && (!members || !members[user?.uid]))) {
      if (this.playerSessionService) {
        this.playerSessionService.clearRoomSession(code);
      }
    }

    // Clear any leftover kickedMembers flag on server so kicked player can join fresh
    if (user && roomExists && roomData && roomData.kickedMembers && roomData.kickedMembers[user.uid]) {
      this.firebaseService.clearKickedMember(code, user.uid).catch(() => {});
    }

    // Check if room currently has an active GM (someone other than this user)
    const hasActiveGM = memberUids.some(uid => uid !== user?.uid && members[uid] && members[uid].role === 'game_master');

    const existingMemberByToken = sessionToken 
      ? Object.values(members || {}).find(m => m && m.sessionToken === sessionToken) 
      : null;
    const isReturning = Boolean(savedMember || (members && members[user?.uid]) || existingMemberByToken);

    if (roomExists && !isReturning && hasActiveGM) {
      const playerCount = Object.values(members || {}).filter(m => m && m.role === 'player').length;
      if (playerCount >= maxPlayers) {
        return {
          isAllowed: false,
          reason: 'ROOM_FULL',
          maxPlayers,
          roomExists: true
        };
      }
    }

    if (!isReturning) {
      const isCapacityOk = await this.firebaseService.checkServerCapacity(GAME_CONFIG.SERVER_MAX_CONNECTIONS);
      if (!isCapacityOk) {
        return {
          isAllowed: false,
          reason: 'SERVER_FULL',
          message: t('alert.serverFullMsg')
        };
      }
    }

    return {
      isAllowed: true,
      clientIp,
      roomExists,
      roomData,
      user,
      members,
      memberUids,
      hasActiveGM,
      sessionToken,
      savedMember,
      maxPlayers
    };
  }
}
