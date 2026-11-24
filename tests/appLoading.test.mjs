import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LobbyViewRenderer } from '../js/renderers/LobbyViewRenderer.js';
import { LobbyInputHandler } from '../js/controllers/lobby/LobbyInputHandler.js';

function createMockElement(initialText = '') {
  const classes = new Set();
  const attrs = new Map();
  return {
    textContent: initialText,
    style: {},
    classList: {
      add: (...names) => names.forEach((n) => classes.add(n)),
      remove: (...names) => names.forEach((n) => classes.delete(n)),
      contains: (name) => classes.has(name)
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => attrs.get(k) ?? null
  };
}

describe('LobbyViewRenderer app loading overlay', () => {
  it('updates status text only for non-empty strings', () => {
    const overlay = createMockElement();
    const status = createMockElement('กำลังโหลดทรัพยากรเกม...');
    const view = new LobbyViewRenderer({
      appLoadingOverlay: overlay,
      appLoadingStatus: status
    });

    view.setAppLoadingStatus('กำลังเชื่อมต่อเซิร์ฟเวอร์...');
    assert.equal(status.textContent, 'กำลังเชื่อมต่อเซิร์ฟเวอร์...');

    view.setAppLoadingStatus('   ');
    view.setAppLoadingStatus(null);
    assert.equal(status.textContent, 'กำลังเชื่อมต่อเซิร์ฟเวอร์...');
  });

  it('hides overlay immediately when fadeDurationMs <= 0', () => {
    const overlay = createMockElement();
    const status = createMockElement();
    const view = new LobbyViewRenderer({
      appLoadingOverlay: overlay,
      appLoadingStatus: status
    });

    view.hideAppLoading(0);
    assert.equal(overlay.classList.contains('is-hidden'), true);
    assert.equal(overlay.getAttribute('aria-busy'), 'false');
    assert.equal(overlay.getAttribute('aria-hidden'), 'true');
    assert.equal(overlay.style.display, 'none');
  });

  it('cancels pending hide timer when showAppLoading is called before fade completes', async () => {
    const overlay = createMockElement();
    const status = createMockElement();
    const view = new LobbyViewRenderer({
      appLoadingOverlay: overlay,
      appLoadingStatus: status
    });

    view.hideAppLoading(40);
    assert.equal(overlay.classList.contains('is-hidden'), true);

    view.showAppLoading('กำลังดึงรหัสห้องเดิม...');
    assert.equal(overlay.style.display, 'flex');
    assert.equal(overlay.classList.contains('is-hidden'), false);
    assert.equal(overlay.getAttribute('aria-busy'), 'true');
    assert.equal(overlay.getAttribute('aria-hidden'), 'false');
    assert.equal(status.textContent, 'กำลังดึงรหัสห้องเดิม...');

    await new Promise((resolve) => setTimeout(resolve, 70));
    assert.equal(overlay.style.display, 'flex');
  });
});

describe('LobbyInputHandler.prefillLastActiveRoomCode', () => {
  it('prefills saved room code with onStatus callback without toggling checking indicator', async () => {
    const statuses = [];
    const checkingCalls = [];
    const input = { value: '' };
    const handler = new LobbyInputHandler(
      {
        roomCodeInput: input,
        setLobbyChecking: (flag) => checkingCalls.push(flag)
      },
      { getLastActiveRoomCode: () => 'TH1234' }
    );

    const code = await handler.prefillLastActiveRoomCode({
      showLobbyChecking: false,
      delayMs: 0,
      onStatus: (msg) => statuses.push(msg)
    });

    assert.equal(code, 'TH1234');
    assert.equal(input.value, 'TH1234');
    assert.deepEqual(statuses, ['กำลังดึงรหัสห้องเดิม...']);
    assert.deepEqual(checkingCalls, []);
  });

  it('skips prefill when roomCodeInput already holds a QR invite code', async () => {
    const statuses = [];
    const input = { value: 'QR9999' };
    const handler = new LobbyInputHandler(
      { roomCodeInput: input },
      { getLastActiveRoomCode: () => 'TH1234' }
    );

    const code = await handler.prefillLastActiveRoomCode({
      showLobbyChecking: false,
      delayMs: 0,
      onStatus: (msg) => statuses.push(msg)
    });

    assert.equal(code, null);
    assert.equal(input.value, 'QR9999');
    assert.deepEqual(statuses, []);
  });

  it('returns null when no saved room code exists', async () => {
    const statuses = [];
    const input = { value: '' };
    const handler = new LobbyInputHandler(
      { roomCodeInput: input },
      { getLastActiveRoomCode: () => null }
    );

    const code = await handler.prefillLastActiveRoomCode({
      showLobbyChecking: false,
      delayMs: 0,
      onStatus: (msg) => statuses.push(msg)
    });

    assert.equal(code, null);
    assert.equal(input.value, '');
    assert.deepEqual(statuses, []);
  });
});
