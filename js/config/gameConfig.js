/**
 * gameConfig.js - Centralized game constants and default balances.
 */
export const GAME_CONFIG = {
  INITIAL_CASH: 20000,
  DEFAULT_SALARY: 10000,
  ROOM_TTL_MS: 3 * 60 * 60 * 1000,
  DEFAULT_MAX_PLAYERS: 5,
  SERVER_MAX_CONNECTIONS: 95,
  MAX_UNDO_HISTORY: 50,
  ROOM_CODES_CACHE_TTL_MS: 10 * 60 * 1000,
  MIN_STOCK_PRICE: 100,
  GM_DISCONNECT_GRACE_MS: 15000,
  DEFAULT_DEBT_PORTFOLIO: { fixAccount: 0, bond10Y: 0, bond20Y: 0 }
};
