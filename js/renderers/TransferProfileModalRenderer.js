/**
 * TransferProfileModalRenderer - Dedicated renderer for the 2-step Transfer Profile Modal
 * (selecting an offline character profile and transferring it to an online player).
 * Adheres to Single Responsibility Principle (SRP).
 */
import { escapeHtml } from '../utils/htmlUtils.js';
import { t } from '../services/I18nService.js';

export class TransferProfileModalRenderer {
  constructor() {
    this.transferProfileModal = document.getElementById('transferProfileModal');
    this.transferProfileStep1 = document.getElementById('transferProfileStep1');
    this.transferProfileStep2 = document.getElementById('transferProfileStep2');
    this.transferProfileOldList = document.getElementById('transferProfileOldList');
    this.transferProfileNewList = document.getElementById('transferProfileNewList');
    this.transferProfileTargetName = document.getElementById('transferProfileTargetName');
    this.closeTransferProfileModalBtn = document.getElementById('closeTransferProfileModalBtn');
    this.backTransferProfileModalBtn = document.getElementById('backTransferProfileModalBtn');
    this.confirmTransferProfileModalBtn = document.getElementById('confirmTransferProfileModalBtn');
    this.selectedOldProfileUid = null;
    this.selectedNewProfileUid = null;
  }

  show(offlinePlayers = [], onlinePlayers = [], onConfirm = null) {
    if (!this.transferProfileModal) return;

    this.selectedOldProfileUid = null;
    this.selectedNewProfileUid = null;
    this.transferProfileStep1.style.display = 'block';
    this.transferProfileStep2.style.display = 'none';
    this.confirmTransferProfileModalBtn.disabled = true;
    this.confirmTransferProfileModalBtn.style.opacity = '0.5';
    this.confirmTransferProfileModalBtn.style.cursor = 'not-allowed';

    // Render Step 1
    this.transferProfileOldList.innerHTML = '';
    if (offlinePlayers.length === 0) {
      this.transferProfileOldList.innerHTML = `<div class="kick-player-empty text-center p-4 text-gray-500">${escapeHtml(t('modal.noOfflineProfile'))}</div>`;
    } else {
      offlinePlayers.forEach(player => {
        const safeInitial = escapeHtml((player.displayName || 'P').charAt(0).toUpperCase());
        const safeName = escapeHtml(player.displayName || 'Player');
        const item = document.createElement('div');
        item.className = 'kick-player-item';
        item.innerHTML = `
          <div class="kick-player-info">
            <div class="kick-player-avatar bg-gray-700">${safeInitial}</div>
            <div>
              <div class="kick-player-name text-gray-400">${safeName} <span class="text-[10px] bg-red-900/50 text-red-400 px-1.5 py-0.5 rounded ml-1">${escapeHtml(t('management.offlineTitle'))}</span></div>
              <div class="kick-player-stats">${escapeHtml(t('management.cashLabel'))} ${(player.portfolio?.cash || 0).toLocaleString('en-US')}</div>
            </div>
          </div>
          <div class="kick-player-radio-indicator"></div>
        `;
        item.addEventListener('click', () => {
          this.transferProfileOldList.querySelectorAll('.kick-player-item').forEach(el => el.classList.remove('selected'));
          item.classList.add('selected');
          this.selectedOldProfileUid = player.uid;
          this.transferProfileTargetName.textContent = `[${player.displayName}]`;

          setTimeout(() => {
            this.transferProfileStep1.style.display = 'none';
            this.transferProfileStep2.style.display = 'block';
          }, 300);
        });
        this.transferProfileOldList.appendChild(item);
      });
    }

    // Render Step 2
    this.transferProfileNewList.innerHTML = '';
    if (onlinePlayers.length === 0) {
      this.transferProfileNewList.innerHTML = `<div class="kick-player-empty text-center p-4 text-gray-500">${escapeHtml(t('modal.noOnlinePlayer'))}</div>`;
    } else {
      onlinePlayers.forEach(player => {
        const safeInitial = escapeHtml((player.displayName || 'P').charAt(0).toUpperCase());
        const safeName = escapeHtml(player.displayName || 'Player');
        const item = document.createElement('div');
        item.className = 'kick-player-item';
        item.innerHTML = `
          <div class="kick-player-info">
            <div class="kick-player-avatar bg-blue-900/50 text-blue-300">${safeInitial}</div>
            <div>
              <div class="kick-player-name text-blue-300">${safeName}</div>
            </div>
          </div>
          <div class="kick-player-radio-indicator"></div>
        `;
        item.addEventListener('click', () => {
          this.transferProfileNewList.querySelectorAll('.kick-player-item').forEach(el => el.classList.remove('selected'));
          item.classList.add('selected');
          this.selectedNewProfileUid = player.uid;
          this.confirmTransferProfileModalBtn.disabled = false;
          this.confirmTransferProfileModalBtn.style.opacity = '1';
          this.confirmTransferProfileModalBtn.style.cursor = 'pointer';
        });
        this.transferProfileNewList.appendChild(item);
      });
    }

    this.transferProfileModal.style.display = 'flex';

    const handleClose = () => { this.transferProfileModal.style.display = 'none'; cleanup(); };
    const handleBack = () => {
      this.transferProfileStep2.style.display = 'none';
      this.transferProfileStep1.style.display = 'block';
      this.selectedNewProfileUid = null;
      this.transferProfileNewList.querySelectorAll('.kick-player-item').forEach(el => el.classList.remove('selected'));
      this.confirmTransferProfileModalBtn.disabled = true;
      this.confirmTransferProfileModalBtn.style.opacity = '0.5';
      this.confirmTransferProfileModalBtn.style.cursor = 'not-allowed';
    };
    const handleConfirm = () => {
      if (this.selectedOldProfileUid && this.selectedNewProfileUid) {
        if (onConfirm) onConfirm(this.selectedOldProfileUid, this.selectedNewProfileUid);
        handleClose();
      }
    };

    const cleanup = () => {
      this.closeTransferProfileModalBtn.onclick = null;
      this.backTransferProfileModalBtn.onclick = null;
      this.confirmTransferProfileModalBtn.onclick = null;
    };

    this.closeTransferProfileModalBtn.onclick = handleClose;
    this.backTransferProfileModalBtn.onclick = handleBack;
    this.confirmTransferProfileModalBtn.onclick = handleConfirm;
  }

  hide() {
    if (this.transferProfileModal) this.transferProfileModal.style.display = 'none';
  }
}
