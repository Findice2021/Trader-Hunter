/**
 * validationUtils.js - Shared validation helpers for player inputs.
 */

/**
 * Validates a player's display name for length, reserved GM names, and room uniqueness.
 * @param {string} rawName
 * @param {Set<string>} [existingNames]
 * @returns {{ valid: boolean, name: string, error: string|null }}
 */
export function validatePlayerName(rawName, existingNames = new Set()) {
  const name = String(rawName || '').trim();
  if (!name) {
    return { valid: false, name, error: "กรุณากรอกชื่อผู้เล่น" };
  }
  if (name.length < 1 || name.length > 20) {
    return { valid: false, name, error: "ความยาวชื่อต้องอยู่ระหว่าง 1 - 20 ตัวอักษร" };
  }
  const upper = name.toUpperCase();
  if (upper === 'GM' || upper === 'GAME MASTER' || upper === 'GAME_MASTER') {
    return { valid: false, name, error: "สงวนสิทธิ์ห้ามใช้ชื่อ GM หรือ Game Master" };
  }
  if (existingNames && existingNames.has(name)) {
    return { valid: false, name, error: `ชื่อ "${name}" มีผู้เล่นอื่นในห้องใช้อยู่แล้ว โปรดตั้งชื่ออื่น` };
  }
  return { valid: true, name, error: null };
}
