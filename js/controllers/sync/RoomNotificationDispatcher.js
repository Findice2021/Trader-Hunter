/**
 * RoomNotificationDispatcher - Detects timestamped room events (order approval/rejection,
 * salary, dividend, debt interest, expense deductions, and new GM orders)
 * and fires Toast notifications and Sound cues without duplicate alerts.
 * Adheres to Single Responsibility Principle (SRP).
 */
import { t } from '../../services/I18nService.js';

export class RoomNotificationDispatcher {
  constructor({ renderer, soundService }) {
    this.renderer = renderer;
    this.soundService = soundService;

    this.prevSalaryTimestamp = null;
    this.prevDividendTimestamp = null;
    this.prevDebtInterestTimestamp = null;
    this.prevExpenseTimestamp = null;
    this.prevProcessedTimestamp = null;
    this.prevGMOrderIds = null;
  }

  /**
   * Fires player-specific toast + sound notifications when timestamps advance.
   */
  dispatchPlayerNotifications(roomData, currentUid) {
    if (!roomData || !currentUid) return;

    const lastOrderMap = roomData.lastProcessedOrder || roomData.lastOrderProcessed || {};
    const myLastOrder = lastOrderMap[currentUid];
    if (myLastOrder && myLastOrder.timestamp && myLastOrder.timestamp !== this.prevProcessedTimestamp) {
      this.prevProcessedTimestamp = myLastOrder.timestamp;
      const vol = myLastOrder.volume || 1;
      const unitLabel = vol === 1 ? t('common.shareUnit') : t('common.shares');
      if (myLastOrder.status === 'APPROVED') {
        if (this.soundService) this.soundService.playApprove();
        this.renderer.showTopToast(
          t('toast.orderApprovedTitle'),
          t('toast.orderApprovedPlayer', { type: myLastOrder.type, symbol: myLastOrder.symbol, volume: vol, unit: unitLabel }),
          "approved"
        );
      } else if (myLastOrder.status === 'REJECTED') {
        if (this.soundService) this.soundService.playReject();
        this.renderer.showTopToast(
          t('toast.orderRejectedTitle'),
          t('toast.orderRejectedPlayer', { type: myLastOrder.type, symbol: myLastOrder.symbol, volume: vol, unit: unitLabel }),
          "rejected"
        );
      }
    }

    const lastSalaryMap = roomData.lastSalaryReceived || {};
    const mySalary = lastSalaryMap[currentUid];
    if (mySalary && mySalary.timestamp && mySalary.timestamp !== this.prevSalaryTimestamp) {
      this.prevSalaryTimestamp = mySalary.timestamp;
      if (this.soundService) this.soundService.playReceiveMoney();
      this.renderer.showTopToast(
        t('toast.salaryReceivedTitle'),
        t('toast.salaryReceivedMsg', { amount: Number(mySalary.amount || 10000).toLocaleString() }),
        "success"
      );
    }

    const lastDividendMap = roomData.lastDividendReceived || roomData.lastInterestReceived || {};
    const myDividend = lastDividendMap[currentUid];
    if (myDividend && myDividend.timestamp && myDividend.timestamp !== this.prevDividendTimestamp) {
      this.prevDividendTimestamp = myDividend.timestamp;
      if (this.soundService) this.soundService.playReceiveMoney();
      this.renderer.showTopToast(
        t('toast.dividendReceivedTitle'),
        t('toast.dividendReceivedMsg', { amount: Number(myDividend.amount || 0).toLocaleString('en-US') }),
        "success"
      );
    }

    const lastDebtInterestMap = roomData.lastDebtInterestReceived || {};
    const myDebtInterest = lastDebtInterestMap[currentUid];
    if (myDebtInterest && myDebtInterest.timestamp && myDebtInterest.timestamp !== this.prevDebtInterestTimestamp) {
      this.prevDebtInterestTimestamp = myDebtInterest.timestamp;
      if (this.soundService) this.soundService.playReceiveMoney();
      this.renderer.showTopToast(
        t('toast.debtInterestReceivedTitle'),
        t('toast.debtInterestReceivedMsg', { amount: Number(myDebtInterest.amount || 0).toLocaleString('en-US') }),
        "success"
      );
    }

    const lastExpenseMap = roomData.lastExpenseDeducted || {};
    const myExpense = lastExpenseMap[currentUid];
    if (myExpense && myExpense.timestamp && myExpense.timestamp !== this.prevExpenseTimestamp) {
      this.prevExpenseTimestamp = myExpense.timestamp;
      if (this.soundService) this.soundService.playDownPrice();
      this.renderer.showTopToast(
        t('toast.expenseDeductedTitle'),
        t('toast.expenseDeductedPlayer', { amount: Number(myExpense.amount || 0).toLocaleString('en-US') }),
        "warning"
      );
    }
  }

  /**
   * Fires GM toast + warning sound when new pending orders arrive.
   */
  dispatchGMOrderNotifications(orders = {}) {
    const currentGMOrderIds = new Set(Object.keys(orders));
    if (this.prevGMOrderIds) {
      currentGMOrderIds.forEach(orderId => {
        if (!this.prevGMOrderIds.has(orderId)) {
          const newOrder = orders[orderId];
          if (this.soundService) this.soundService.playWarning();
          this.renderer.showTopToast(
            t('toast.newOrderTitle'),
            t('toast.newOrderMsg', { name: newOrder.username || t('common.player'), type: newOrder.type, symbol: newOrder.symbol }),
            "warning"
          );
        }
      });
    }
    this.prevGMOrderIds = currentGMOrderIds;
  }

  reset() {
    this.prevGMOrderIds = null;
  }
}
