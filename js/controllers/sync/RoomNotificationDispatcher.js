/**
 * RoomNotificationDispatcher - Detects timestamped room events (order approval/rejection,
 * salary, dividend, debt interest, expense deductions, and new GM orders)
 * and fires Toast notifications and Sound cues without duplicate alerts.
 * Adheres to Single Responsibility Principle (SRP).
 */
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
      if (myLastOrder.status === 'APPROVED') {
        if (this.soundService) this.soundService.playApprove();
        this.renderer.showTopToast(
          "ORDER APPROVED",
          `คำสั่ง ${myLastOrder.type} หุ้น ${myLastOrder.symbol} (${myLastOrder.volume || 1} หุ้น) ได้รับการอนุมัติแล้ว`,
          "approved"
        );
      } else if (myLastOrder.status === 'REJECTED') {
        if (this.soundService) this.soundService.playReject();
        this.renderer.showTopToast(
          "ORDER REJECTED",
          `คำสั่ง ${myLastOrder.type} หุ้น ${myLastOrder.symbol} (${myLastOrder.volume || 1} หุ้น) ถูกปฏิเสธโดย GM`,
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
        "SALARY RECEIVED",
        `คุณได้รับเงินเดือนจำนวน ${Number(mySalary.amount || 10000).toLocaleString()} บาทจาก GM`,
        "success"
      );
    }

    const lastDividendMap = roomData.lastDividendReceived || roomData.lastInterestReceived || {};
    const myDividend = lastDividendMap[currentUid];
    if (myDividend && myDividend.timestamp && myDividend.timestamp !== this.prevDividendTimestamp) {
      this.prevDividendTimestamp = myDividend.timestamp;
      if (this.soundService) this.soundService.playReceiveMoney();
      this.renderer.showTopToast(
        "DIVIDEND RECEIVED",
        `คุณได้รับเงินปันผลหุ้นจำนวน ${Number(myDividend.amount || 0).toLocaleString('en-US')} บาทจาก GM`,
        "success"
      );
    }

    const lastDebtInterestMap = roomData.lastDebtInterestReceived || {};
    const myDebtInterest = lastDebtInterestMap[currentUid];
    if (myDebtInterest && myDebtInterest.timestamp && myDebtInterest.timestamp !== this.prevDebtInterestTimestamp) {
      this.prevDebtInterestTimestamp = myDebtInterest.timestamp;
      if (this.soundService) this.soundService.playReceiveMoney();
      this.renderer.showTopToast(
        "DEBT INTEREST RECEIVED",
        `คุณได้รับดอกเบี้ยเงินกู้จำนวน ${Number(myDebtInterest.amount || 0).toLocaleString('en-US')} บาทจาก GM`,
        "success"
      );
    }

    const lastExpenseMap = roomData.lastExpenseDeducted || {};
    const myExpense = lastExpenseMap[currentUid];
    if (myExpense && myExpense.timestamp && myExpense.timestamp !== this.prevExpenseTimestamp) {
      this.prevExpenseTimestamp = myExpense.timestamp;
      if (this.soundService) this.soundService.playDownPrice();
      this.renderer.showTopToast(
        "EXPENSE DEDUCTED",
        `คุณถูกหักค่าใช้จ่ายจำนวน ${Number(myExpense.amount || 0).toLocaleString('en-US')} บาทโดย GM`,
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
            "NEW ORDER RECEIVED",
            `${newOrder.username || 'ผู้เล่น'} ได้ส่งคำสั่ง ${newOrder.type} หุ้น ${newOrder.symbol}`,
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
