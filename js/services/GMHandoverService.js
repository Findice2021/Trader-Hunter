import { GAME_CONFIG } from '../config/gameConfig.js';

/**
 * GMHandoverService - Manages GM role transfer operations and player data backup/restoration.
 * 
 * Follows Single Responsibility Principle (SRP):
 * Only handles the logic and state transitions of GM role transfers.
 */
export class GMHandoverService {
  /**
   * Filters and formats active players eligible to receive GM role.
   * Excludes the current GM.
   * @param {Object} members Room members dictionary
   * @param {string} currentGmUid Current GM user id
   * @returns {Array<Object>} List of eligible player objects
   */
  static getEligiblePlayers(members, currentGmUid) {
    if (!members) return [];
    return Object.entries(members)
      .filter(([uid, data]) => uid !== currentGmUid && data && data.role === 'player')
      .map(([uid, data]) => ({
        uid,
        displayName: data.displayName || 'Player',
        cash: data.portfolio?.cash ?? 20000,
        stocks: data.portfolio?.stocks || {},
        debt: data.portfolio?.debt || {},
        joinedAt: data.joinedAt || 0
      }));
  }

  /**
   * Generates next available player name if original GM transitions into player mode.
   * @param {Object} members 
   * @returns {string} e.g. "Player_2"
   */
  static getNextAvailablePlayerName(members) {
    const existingNames = new Set(
      Object.values(members || {})
        .filter(m => m && m.role === 'player' && m.displayName)
        .map(m => m.displayName)
    );
    let nextIndex = 1;
    while (existingNames.has(`Player_${nextIndex}`)) {
      nextIndex++;
    }
    return `Player_${nextIndex}`;
  }

  /**
   * Demotes a GM member back to player within a mutable roomData object (used inside RTDB transactions).
   * Restores backupPlayerProfile if available or assigns next available Player_N name and initial cash.
   * @param {Object} currentData Mutable room snapshot object
   * @param {string} gmUid UID of the GM to demote
   * @returns {boolean} True if demotion was applied
   */
  static demoteGmInRoomData(currentData, gmUid) {
    const gmData = currentData?.members?.[gmUid];
    if (!gmData) return false;

    const backup = gmData.backupPlayerProfile;
    if (backup) {
      gmData.role = 'player';
      gmData.displayName = backup.displayName || 'Player';
      gmData.portfolio = backup.portfolio
        ? JSON.parse(JSON.stringify(backup.portfolio))
        : { cash: GAME_CONFIG.INITIAL_CASH };
      gmData.backupPlayerProfile = null;
    } else {
      const otherMembers = Object.fromEntries(
        Object.entries(currentData.members).filter(([uid]) => uid !== gmUid)
      );
      gmData.role = 'player';
      gmData.displayName = GMHandoverService.getNextAvailablePlayerName(otherMembers);
      gmData.portfolio = { cash: GAME_CONFIG.INITIAL_CASH };
      gmData.backupPlayerProfile = null;
    }

    if (currentData.savedMembers && gmData.sessionToken && currentData.savedMembers[gmData.sessionToken]) {
      const sTok = gmData.sessionToken;
      currentData.savedMembers[sTok].role = 'player';
      currentData.savedMembers[sTok].displayName = gmData.displayName;
      currentData.savedMembers[sTok].portfolio = gmData.portfolio;
      currentData.savedMembers[sTok].backupPlayerProfile = null;
    }

    return true;
  }
}
