import { FirebaseService } from './FirebaseService.js';
import { MarketState } from './MarketState.js';
import { MarketRenderer } from './MarketRenderer.js';
import { MarketController } from './MarketController.js';
import { InAppBrowserService } from './services/InAppBrowserService.js';
import { BrowserSupportService } from './services/BrowserSupportService.js';

document.addEventListener('DOMContentLoaded', async () => {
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
  const controller = new MarketController(state, renderer, firebaseService);
  
  // Show lobby screen underneath the boot overlay so it is ready immediately on fade-out
  renderer.showLobby();

  try {
    renderer.setAppLoadingStatus('กำลังเชื่อมต่อเซิร์ฟเวอร์...');
    await firebaseService.init();
    await controller.init();
  } catch (error) {
    console.error("Initialization error:", error);
    renderer.showErrorAlert("การเชื่อมต่อล้มเหลว", "ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์หลักของ Firebase ได้");
  } finally {
    renderer.hideAppLoading();
  }
});
