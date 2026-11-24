/**
 * ClipboardService - Cross-platform clipboard copy helper with iOS Safari fallback.
 * Uses navigator.clipboard when available, falling back to an off-screen readonly textarea
 * with setSelectionRange so iOS Safari and In-App WebViews can copy reliably.
 */
export class ClipboardService {
  /**
   * Copies plain text to the system clipboard.
   * @param {string} text
   * @returns {Promise<boolean>} true if copy succeeded, false otherwise
   */
  static async copyText(text) {
    const value = String(text ?? '');
    if (!value) return false;

    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(value);
        return true;
      } catch (e) {
        // Fall through to execCommand fallback (common in non-HTTPS contexts or restricted iOS WebViews)
      }
    }

    if (typeof document === 'undefined' || !document.body) {
      return false;
    }

    const activeEl = document.activeElement;
    const selection = typeof window !== 'undefined' && typeof window.getSelection === 'function'
      ? window.getSelection()
      : null;
    const savedRange = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;

    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.readOnly = true;
    textarea.setAttribute('readonly', '');
    textarea.contentEditable = 'true';
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '-9999px';
    textarea.style.fontSize = '16px';
    textarea.style.opacity = '0';

    let copied = false;
    try {
      document.body.appendChild(textarea);
      if (typeof textarea.focus === 'function') {
        textarea.focus({ preventScroll: true });
      }
      if (typeof textarea.select === 'function') {
        textarea.select();
      }
      if (typeof textarea.setSelectionRange === 'function') {
        textarea.setSelectionRange(0, value.length);
      }
      if (typeof document.execCommand === 'function') {
        copied = document.execCommand('copy');
      }
    } catch (e) {
      copied = false;
    } finally {
      if (textarea.parentNode) {
        textarea.parentNode.removeChild(textarea);
      }
      if (selection) {
        try {
          selection.removeAllRanges();
          if (savedRange) selection.addRange(savedRange);
        } catch (e) {}
      }
      if (activeEl && typeof activeEl.focus === 'function' && activeEl !== document.body) {
        try {
          activeEl.focus({ preventScroll: true });
        } catch (e) {}
      }
    }

    return copied;
  }
}
