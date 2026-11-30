import { FirebaseService } from './FirebaseService.js';
import { MarketState } from './MarketState.js';
import { MarketRenderer } from './MarketRenderer.js';
import { MarketController } from './MarketController.js';
import { InAppBrowserService } from './services/InAppBrowserService.js';
import { BrowserSupportService } from './services/BrowserSupportService.js';
import { VersionUpdateService } from './services/VersionUpdateService.js';
import { i18n, t } from './services/I18nService.js';

document.addEventListener('DOMContentLoaded', async () => {
  i18n.applyToDOM();
  i18n.bindToggleButtons();

  // 1. Verify Browser feature support (WebSocket, Storage, Crypto, Fetch)
  const isSupported = BrowserSupportService.notifyIfUnsupported();
  if (!isSupported) {
    const overlay = document.getElementById('appLoadingOverlay');
    if (overlay) {
      overlay.style.display = 'none';
    }
    return;
  }

  // 2. Initialize In-App Browser detection & guidance for LINE, Facebook, Instagram
  const inAppBrowserService = new InAppBrowserService();
  inAppBrowserService.init();

  const priceGrid = document.getElementById('priceGrid');
  const originalCards = Array.from(priceGrid.querySelectorAll('.price-card'));
  
  const firebaseService = new FirebaseService();
  const state = new MarketState(originalCards);
  const renderer = new MarketRenderer();

  // 3. Check deployed app version and clear stale browser caches before booting lobby/Firebase
  const versionUpdateService = new VersionUpdateService();
  renderer.setAppLoadingStatus(t('loading.checkingVersion'));
  const updateResult = await versionUpdateService.checkAndApplyUpdate({
    onStatus: (msg) => renderer.setAppLoadingStatus(msg)
  });
  if (updateResult && updateResult.reloaded) {
    return;
  }

  const controller = new MarketController(state, renderer, firebaseService);
  
  // Show lobby screen underneath the boot overlay so it is ready immediately on fade-out
  renderer.showLobby();

  try {
    renderer.setAppLoadingStatus(t('loading.connecting'));
    await firebaseService.init();
    await controller.init();
    versionUpdateService.bindLobbyAutoUpdate({ isInRoom: () => Boolean(state.roomCode) });
  } catch (error) {
    console.error("Initialization error:", error);
    renderer.showErrorAlert(t('alert.initFailedTitle'), t('alert.initFailedMsg'));
  } finally {
    renderer.hideAppLoading();
  }
});
