/**
 * FinanceModalController - Owns the GM Expense (Finance) Modal state, player selection,
 * preset/custom amount controls, validation, and expense deduction submission.
 * Adheres to Single Responsibility Principle (SRP).
 */
import { t } from '../../services/I18nService.js';

export class FinanceModalController {
  constructor({ renderer, tradeController, onRefreshManagement = null }) {
    this.renderer = renderer;
    this.tradeController = tradeController;
    this.onRefreshManagement = onRefreshManagement;
    this.selectedPlayerUid = null;
  }

  bind() {
    if (this.renderer.openFinanceModalBtn) {
      this.renderer.openFinanceModalBtn.addEventListener('click', (e) => {
        e.preventDefault();
        if (this.renderer.financeModal) {
          this.renderer.financeModal.style.display = 'flex';
          this.renderer.financeModal.classList.add('show');
        }
      });
    }

    if (this.renderer.closeFinanceModalBtn) {
      this.renderer.closeFinanceModalBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.closeModal();
        if (typeof this.onRefreshManagement === 'function') {
          this.onRefreshManagement();
        }
      });
    }

    if (this.renderer.confirmFinanceModalBtn) {
      this.renderer.confirmFinanceModalBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        const selectedUid = this.selectedPlayerUid;
        const amountStr = this.renderer.financeAmountInput ? this.renderer.financeAmountInput.value : '';
        const amount = parseInt(amountStr, 10);

        if (selectedUid && !isNaN(amount) && amount > 0) {
          this.renderer.confirmFinanceModalBtn.disabled = true;
          this.renderer.confirmFinanceModalBtn.textContent = t('modal.financeDeducting');

          await this.tradeController.deductPlayerExpense(selectedUid, amount);

          this.renderer.confirmFinanceModalBtn.textContent = t('common.confirm');
          this.resetSelectionUI();

          if (typeof this.onRefreshManagement === 'function') {
            this.onRefreshManagement();
          }

          if (this.renderer.financeModal) {
            this.renderer.financeModal.classList.remove('show');
            this.renderer.financeModal.style.display = 'none';
          }
        }
      });
    }

    if (this.renderer.financePresetBtns) {
      this.renderer.financePresetBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          this._clearPresetHighlights();
          btn.classList.add('active-preset');

          if (this.renderer.financeAmountInput) {
            this.renderer.financeAmountInput.style.display = 'none';
            this.renderer.financeAmountInput.value = btn.getAttribute('data-amount');
          }
          this._setConfirmEnabled(true);
        });
      });
    }

    if (this.renderer.financeCustomBtn) {
      this.renderer.financeCustomBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this._clearPresetHighlights();
        this.renderer.financeCustomBtn.classList.add('active-custom');

        if (this.renderer.financeAmountInput) {
          this.renderer.financeAmountInput.style.display = 'block';
          this.renderer.financeAmountInput.value = '';
          this.renderer.financeAmountInput.focus();
        }
        this._setConfirmEnabled(false);
      });
    }

    if (this.renderer.financeAmountInput) {
      this.renderer.financeAmountInput.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        this._setConfirmEnabled(!isNaN(val) && val > 0);
      });
    }
  }

  handlePlayerSelection(uid, meta = {}) {
    if (meta.cleared) {
      this.handleSelectionCleared();
      return;
    }

    const listEl = meta.financePlayerList || this.renderer.financePlayerList;
    if (listEl) {
      listEl.querySelectorAll('.kick-player-item').forEach(el => el.classList.remove('selected'));
    }

    if (this.selectedPlayerUid === uid) {
      this.selectedPlayerUid = null;
      if (this.renderer.financeAmountContainer) {
        this.renderer.financeAmountContainer.style.display = 'none';
      }
      this._setConfirmEnabled(false);
    } else {
      this.selectedPlayerUid = uid;
      if (meta.item) {
        meta.item.classList.add('selected');
      }
      if (this.renderer.financeAmountContainer) {
        this.renderer.financeAmountContainer.style.display = 'block';
      }
      this._clearPresetHighlights();
      if (this.renderer.financeAmountInput) {
        this.renderer.financeAmountInput.style.display = 'none';
        this.renderer.financeAmountInput.value = '';
      }
      this._setConfirmEnabled(false);
    }
  }

  handleSelectionCleared() {
    this.resetSelectionUI();
  }

  closeModal() {
    if (this.renderer.financeModal) {
      this.renderer.financeModal.classList.remove('show');
      this.renderer.financeModal.style.display = 'none';
    }
    this.resetSelectionUI();
  }

  resetSelectionUI() {
    this.selectedPlayerUid = null;
    this._clearPresetHighlights();
    if (this.renderer.financeAmountContainer) {
      this.renderer.financeAmountContainer.style.display = 'none';
    }
    if (this.renderer.financeAmountInput) {
      this.renderer.financeAmountInput.style.display = 'none';
      this.renderer.financeAmountInput.value = '';
    }
    this._setConfirmEnabled(false);
  }

  _clearPresetHighlights() {
    if (this.renderer.financePresetBtns) {
      this.renderer.financePresetBtns.forEach(b => b.classList.remove('active-preset'));
    }
    if (this.renderer.financeCustomBtn) {
      this.renderer.financeCustomBtn.classList.remove('active-custom');
    }
  }

  _setConfirmEnabled(enabled) {
    const confirmBtn = this.renderer.confirmFinanceModalBtn;
    if (!confirmBtn) return;
    confirmBtn.disabled = !enabled;
    confirmBtn.style.opacity = enabled ? '1' : '0.5';
    confirmBtn.style.cursor = enabled ? 'pointer' : 'not-allowed';
  }
}
