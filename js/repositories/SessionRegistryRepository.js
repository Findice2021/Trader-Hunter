import { ref, get, set, update, onValue, onDisconnect } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

/**
 * SessionRegistryRepository - Manages persistent member session snapshots,
 * server membership verification, and single-active user/IP session lock listeners.
 * Adheres to Single Responsibility Principle (SRP).
 */
export class SessionRegistryRepository {
  constructor(firebaseService) {
    this.firebaseService = firebaseService;
  }

  get realtimeDb() {
    return this.firebaseService.realtimeDb;
  }

  getUserInBoardRef(roomCode, userId) {
    return ref(this.realtimeDb, `traderHunter/gameRooms/${roomCode}/members/${userId}`);
  }

  async saveMemberSnapshot(roomCode, sessionToken, data) {
    if (!roomCode || !sessionToken || !data) return;
    const snapRef = ref(this.realtimeDb, `traderHunter/gameRooms/${roomCode}/savedMembers/${sessionToken}`);
    await update(snapRef, data);
  }

  async getMemberSnapshot(roomCode, sessionToken) {
    if (!roomCode || !sessionToken) return null;
    const snapRef = ref(this.realtimeDb, `traderHunter/gameRooms/${roomCode}/savedMembers/${sessionToken}`);
    const snapshot = await get(snapRef);
    return snapshot.exists() ? snapshot.val() : null;
  }

  async checkMemberExists(roomCode, userId) {
    if (!roomCode || !userId) return false;
    try {
      const memberRef = this.getUserInBoardRef(roomCode, userId);
      const snapshot = await get(memberRef);
      return snapshot.exists();
    } catch (e) {
      console.error("[SessionRegistryRepository] Failed to check member existence on server:", e);
      return false;
    }
  }

  async verifyPlayerExistsOnServer(roomCode, userId, sessionToken = null) {
    if (!roomCode || !userId) return { exists: false, reason: 'INVALID_ARGS' };
    try {
      const memberRef = this.getUserInBoardRef(roomCode, userId);
      const memberSnap = await get(memberRef);
      if (memberSnap.exists()) {
        return {
          exists: true,
          hasMember: true,
          memberData: memberSnap.val()
        };
      }

      if (sessionToken) {
        const snapRef = ref(this.realtimeDb, `traderHunter/gameRooms/${roomCode}/savedMembers/${sessionToken}`);
        const savedSnap = await get(snapRef);
        if (savedSnap.exists()) {
          return {
            exists: true,
            hasSavedMember: true,
            savedMemberData: savedSnap.val()
          };
        }
      }

      return { exists: false, reason: 'MEMBER_NOT_FOUND' };
    } catch (e) {
      console.warn("[SessionRegistryRepository] Server verification network error, permitting active session fallback:", e);
      return { exists: true, fallback: true };
    }
  }

  async registerUserSession(roomCode, userId, sessionId) {
    if (!this.realtimeDb || !roomCode || !userId) return;
    const sessionRef = ref(this.realtimeDb, `traderHunter/gameRooms/${roomCode}/userSessions/${userId}`);
    await set(sessionRef, {
      sessionId,
      userId,
      timestamp: Date.now()
    });
    try {
      onDisconnect(sessionRef).remove();
    } catch (e) {
      console.warn("[SessionRegistryRepository] Could not set onDisconnect on userSession:", e);
    }
  }

  listenToUserSession(roomCode, userId, callback) {
    if (!this.realtimeDb || !roomCode || !userId) return () => {};
    const sessionRef = ref(this.realtimeDb, `traderHunter/gameRooms/${roomCode}/userSessions/${userId}`);
    return onValue(sessionRef, (snapshot) => {
      callback(snapshot.val());
    });
  }

  async registerIpSession(roomCode, sanitizedIp, sessionId, userId) {
    if (!this.realtimeDb || !roomCode || !sanitizedIp) return;
    const sessionRef = ref(this.realtimeDb, `traderHunter/gameRooms/${roomCode}/ipSessions/${sanitizedIp}`);
    await set(sessionRef, {
      sessionId,
      userId,
      timestamp: Date.now()
    });
    try {
      onDisconnect(sessionRef).remove();
    } catch (e) {
      console.warn("[SessionRegistryRepository] Could not set onDisconnect on ipSession:", e);
    }
  }

  listenToIpSession(roomCode, sanitizedIp, callback) {
    if (!this.realtimeDb || !roomCode || !sanitizedIp) return () => {};
    const sessionRef = ref(this.realtimeDb, `traderHunter/gameRooms/${roomCode}/ipSessions/${sanitizedIp}`);
    return onValue(sessionRef, (snapshot) => {
      callback(snapshot.val());
    });
  }
}
