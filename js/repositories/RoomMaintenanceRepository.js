import { ref, get, set } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { GAME_CONFIG } from '../config/gameConfig.js';

/**
 * RoomMaintenanceRepository - Manages room purging, Firestore room-code caching,
 * server capacity checks, and expired/reset room garbage collection.
 * Adheres to Single Responsibility Principle (SRP).
 */
export class RoomMaintenanceRepository {
  constructor(firebaseService) {
    this.firebaseService = firebaseService;
  }

  get realtimeDb() {
    return this.firebaseService.realtimeDb;
  }

  getRoomRef(roomCode) {
    return ref(this.realtimeDb, `traderHunter/gameRooms/${roomCode}`);
  }

  async deleteRoomData(roomCode) {
    if (!roomCode) return;
    try {
      const roomRef = this.getRoomRef(roomCode);
      const boardRef = ref(this.realtimeDb, `traderHunter/boards/${roomCode}`);
      await set(roomRef, null);
      await set(boardRef, null);
    } catch (e) {
      console.error("[RoomMaintenanceRepository] Failed to purge room data:", e);
    }
  }

  async setRoomExpirationIndex(roomCode, expiresAt) {
    // Disabled in No-Rules mode
  }

  registerGlobalPresence() {
    // Disabled in No-Rules mode
  }

  async _getRoomCodes(firestore) {
    let roomCodes = [];
    try {
      let cachedRooms = null;
      let cacheTime = null;
      const CACHE_TTL = GAME_CONFIG.ROOM_CODES_CACHE_TTL_MS;
      try {
        if (typeof sessionStorage !== 'undefined') {
          cachedRooms = sessionStorage.getItem('traderHunter_roomCodes');
          cacheTime = sessionStorage.getItem('traderHunter_roomCodes_time');
        }
      } catch (e) {}

      if (cachedRooms && cacheTime && (Date.now() - parseInt(cacheTime, 10)) < CACHE_TTL) {
        roomCodes = JSON.parse(cachedRooms);
      } else {
        const { getDocs, collection } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
        const roomsSnap = await getDocs(collection(firestore, 'games/traderHunter/rooms'));
        roomCodes = roomsSnap.docs.map(d => d.id);

        try {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem('traderHunter_roomCodes', JSON.stringify(roomCodes));
            sessionStorage.setItem('traderHunter_roomCodes_time', Date.now().toString());
          }
        } catch (e) {}
      }
    } catch (e) {
      console.warn("Failed to fetch room codes:", e);
    }
    return roomCodes;
  }

  async checkServerCapacity(maxConnections = GAME_CONFIG.SERVER_MAX_CONNECTIONS) {
    try {
      const firestore = this.firebaseService.firestore;
      if (!firestore) return true;

      // Use Cache to save Firestore Quotas
      const roomCodes = await this._getRoomCodes(firestore);
      if (!roomCodes || roomCodes.length === 0) return true;

      let totalOnline = 0;

      // Fetch all rooms in parallel (RTDB Bandwidth is virtually free)
      const promises = roomCodes.map(async (code) => {
        try {
          const roomRef = ref(this.realtimeDb, `traderHunter/gameRooms/${code}`);
          const snap = await get(roomRef);
          if (snap.exists()) {
            const data = snap.val();
            if (data.members) {
              const onlineCount = Object.values(data.members).filter(m => m && m.online !== false).length;
              totalOnline += onlineCount;
            }
          }
        } catch (e) {
          // Ignore permission denied for inaccessible rooms
        }
      });

      await Promise.all(promises);

      if (totalOnline >= maxConnections) {
        console.warn(`[Capacity] Server full. Current: ${totalOnline}/${maxConnections}`);
        return false;
      }
      return true;
    } catch (e) {
      console.warn("Failed to check server capacity:", e);
      return true; // Fail open
    }
  }

  async garbageCollectExpiredRooms() {
    try {
      const firestore = this.firebaseService.firestore;
      if (!firestore) return;

      // Use Cache to save Firestore Quotas
      const roomCodes = await this._getRoomCodes(firestore);
      if (!roomCodes || roomCodes.length === 0) return;

      const isTimeSynced = typeof this.firebaseService?.isServerTimeSynced === 'function'
        ? this.firebaseService.isServerTimeSynced()
        : true;
      const now = typeof this.firebaseService?.getServerNow === 'function'
        ? this.firebaseService.getServerNow()
        : Date.now();

      const promises = roomCodes.map(async (code) => {
        try {
          const roomRef = ref(this.realtimeDb, `traderHunter/gameRooms/${code}`);
          const snap = await get(roomRef);
          if (snap.exists()) {
            const data = snap.val();
            // Delete if explicitly expired (per synced server clock) or reset
            if (isTimeSynced && data.expiresAt && now > data.expiresAt) {
              console.log(`[Garbage Collection] Purging expired room: ${code}`);
              await this.deleteRoomData(code);
            } else if (data.status === 'RESET' || data.isReset) {
              console.log(`[Garbage Collection] Purging reset room: ${code}`);
              await this.deleteRoomData(code);
            }
          }
        } catch (e) {}
      });

      await Promise.all(promises);
    } catch (e) {
      console.warn("Garbage collection failed:", e);
    }
  }
}
