/**
 * validationUtils.js - Shared validation helpers for player inputs.
 */
import { t } from '../services/I18nService.js';

/**
 * Validates a player's display name for length, reserved GM names, and room uniqueness.
 * @param {string} rawName
 * @param {Set<string>} [existingNames]
 * @returns {{ valid: boolean, name: string, error: string|null }}
 */
export function validatePlayerName(rawName, existingNames = new Set()) {
  const name = String(rawName || '').trim();
  if (!name) {
    return { valid: false, name, error: t('validation.nameRequired') };
  }
  if (name.length < 1 || name.length > 20) {
    return { valid: false, name, error: t('validation.nameLength') };
  }
  const upper = name.toUpperCase();
  if (upper === 'GM' || upper === 'GAME MASTER' || upper === 'GAME_MASTER') {
    return { valid: false, name, error: t('validation.nameReserved') };
  }
  if (existingNames && existingNames.has(name)) {
    return { valid: false, name, error: t('validation.nameDuplicate', { name }) };
  }
  return { valid: true, name, error: null };
}
