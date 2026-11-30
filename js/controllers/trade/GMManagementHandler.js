import { TradeService, DEBT_INSTRUMENTS } from '../../services/TradeService.js';
import { GAME_CONFIG } from '../../config/gameConfig.js';
import { t } from '../../services/I18nService.js';

/**
 * GMManagementHandler - Handles GM actions: Order Approval/Rejection, Salary, Dividend, & Debt Interest.
 */
export class GMManagementHandler {
  constructor(state, renderer, firebaseService) {
    this.state = state;
    this.renderer = renderer;
    this.firebaseService = firebaseService;
    this._inFlightActions = new Set();
  }

  async _runLocked(actionKey, fn) {
    if (this._inFlightActions.has(actionKey)) return;
    this._inFlightActions.add(actionKey);
    try {
      return await fn();
    } finally {
      this._inFlightActions.delete(actionKey);
    }
  }

  async _loadPlayerMember(playerUid) {
    const roomSnapshot = await this.firebaseService.getRoomStateSnapshot(this.state.roomCode);
    const roomData = roomSnapshot ? roomSnapshot.val() : null;
    const player = roomData?.members?.[playerUid];
    if (!player) {
      this.renderer.showErrorAlert(t('common.error'), t('alert.playerNotFound'));
      return null;
    }
    return {
      roomData,
      player,
      playerName: player.displayName || 'Player'
    };
  }

  _handleCashTxResult(txRes, playerName, fallbackErrorMsg) {
    if (txRes && txRes.success) return true;
    if (txRes && txRes.failureReason === 'MEMBER_NOT_FOUND') {
      this.renderer.showErrorAlert(t('common.error'), t('alert.playerNotFound'));
    } else if (txRes && txRes.failureReason === 'INSUFFICIENT_FUNDS') {
      const currentCash = txRes.currentCash ?? 0;
      this.renderer.showErrorAlert(
        t('alert.insufficientFundsTitle'),
        t('alert.insufficientFundsPlayer', { name: playerName, cash: currentCash.toLocaleString() })
      );
    } else {
      this.renderer.showErrorAlert(t('common.error'), fallbackErrorMsg);
    }
    return false;
  }

  async captureUndoSnapshot() {
    const [boardSnap, roomSnap] = await Promise.all([
      this.firebaseService.getBoardSnapshot(this.state.roomCode),
      this.firebaseService.getRoomStateSnapshot(this.state.roomCode)
    ]);
    const boardData = boardSnap ? boardSnap.val() : null;
    const roomData = roomSnap ? roomSnap.val() : null;

    if (boardData || roomData) {
      this.state.pushUndoSnapshot({
        stocks: boardData ? boardData.stocks : this.state.boardStocks,
        members: roomData ? roomData.members : {},
        pendingOrders: roomData ? roomData.pendingOrders : {}
      });
      this.renderer.updateHistoryControlsUI(true, this.state.canUndo(), this.state.canRedo());
    }
  }

  async approvePlayerOrder(orderId) {
    return this._runLocked(`order:${orderId}`, async () => {
      const order = this.state.pendingOrders ? this.state.pendingOrders[orderId] : null;
      if (!order) return;

      try {
        await this.captureUndoSnapshot();

        const result = await this.firebaseService.approveOrderWithTransaction(
          this.state.roomCode,
          orderId,
          DEBT_INSTRUMENTS
        );

        if (!result.success) {
          if (result.failureReason) {
            if (result.failureReason.startsWith('INSUFFICIENT_FUNDS:')) {
              const name = result.failureReason.split(':')[1];
              this.renderer.showErrorAlert(t('alert.approvalFailedTitle'), t('alert.approveDebtInsufficientCash', { name, symbol: order.symbol }));
            } else if (result.failureReason.startsWith('INSUFFICIENT_DEBT:')) {
              const name = result.failureReason.split(':')[1];
              this.renderer.showErrorAlert(t('alert.approvalFailedTitle'), t('alert.approveDebtNoUnits', { name, symbol: order.symbol }));
            } else if (result.failureReason.startsWith('INSUFFICIENT_CASH:')) {
              const [, cost, cash] = result.failureReason.split(':');
              this.renderer.showErrorAlert(
                t('alert.approvalFailedTitle'),
                t('alert.approveStockInsufficientCash', {
                  name: order.username || t('common.player'),
                  cost: Number(cost).toLocaleString(),
                  cash: Number(cash).toLocaleString()
                })
              );
            } else if (result.failureReason.startsWith('INSUFFICIENT_SHARES:')) {
              this.renderer.showErrorAlert(
                t('alert.approvalFailedTitle'),
                t('alert.approveStockInsufficientShares', {
                  name: order.username || t('common.player'),
                  symbol: order.symbol
                })
              );
            } else if (result.failureReason === 'ORDER_NOT_FOUND') {
              this.renderer.showErrorAlert(t('common.notice'), t('alert.orderAlreadyHandled'));
            } else if (result.failureReason === 'MEMBER_NOT_FOUND') {
              this.renderer.showErrorAlert(t('alert.approvalFailedTitle'), t('alert.orderMemberNotFound'));
            } else {
              this.renderer.showErrorAlert(t('alert.approvalFailedTitle'), t('alert.approveFailed'));
            }
          } else {
            this.renderer.showErrorAlert(t('common.notice'), t('alert.orderAlreadyHandled'));
          }
          return;
        }

        const updatedStocks = order.type === 'BUY'
          ? this.state.getUpdatedStocksForUp(order.symbol)
          : this.state.getUpdatedStocksForDown(order.symbol);

        if (updatedStocks) {
          try {
            await this.firebaseService.updateStocksBoard(this.state.roomCode, updatedStocks);
          } catch (boardError) {
            console.error("Failed to automatically update stock step on board:", boardError);
          }
        }

        this.renderer.showTopToast(
          t('toast.orderApprovedTitle'),
          t('toast.orderApprovedGm', {
            type: order.type,
            symbol: order.symbol,
            name: order.displayName || order.username || t('common.player')
          }),
          "success"
        );

      } catch (error) {
        console.error("Failed to approve order:", error);
        this.renderer.showErrorAlert(t('common.error'), t('alert.approveFailed'));
      }
    });
  }

  async rejectPlayerOrder(orderId) {
    return this._runLocked(`order:${orderId}`, async () => {
      const order = this.state.pendingOrders ? this.state.pendingOrders[orderId] : null;
      try {
        await this.captureUndoSnapshot();

        const result = await this.firebaseService.rejectOrderWithTransaction(
          this.state.roomCode,
          orderId
        );

        if (!result.success) {
          console.warn("Reject order transaction did not commit or order was already handled");
        }

        this.renderer.showTopToast(
          t('toast.orderRejectedTitle'),
          t('toast.orderRejectedGm', {
            type: order ? order.type : '',
            symbol: order ? order.symbol : '',
            name: order ? (order.displayName || order.username || t('common.player')) : t('common.player')
          }),
          "rejected"
        );
      } catch (error) {
        console.error("Failed to reject order:", error);
        this.renderer.showErrorAlert(t('common.error'), t('alert.rejectFailed'));
      }
    });
  }

  async payPlayerSalary(playerUid) {
    return this._runLocked(`salary:${playerUid}`, async () => {
      try {
        const target = await this._loadPlayerMember(playerUid);
        if (!target) return;
        const { playerName } = target;
        const salaryAmount = GAME_CONFIG.DEFAULT_SALARY;
        const formattedSalary = salaryAmount.toLocaleString('en-US');

        const confirmResult = await this.renderer.showConfirmAlert(
          t('alert.confirmSalaryTitle'),
          t('alert.confirmSalaryMsg', { amount: formattedSalary, name: playerName }),
          t('common.yes'),
          t('common.no')
        );

        if (!confirmResult || !confirmResult.isConfirmed) return;

        await this.captureUndoSnapshot();

        const txRes = await this.firebaseService.adjustPlayerCashWithTransaction(this.state.roomCode, playerUid, {
          delta: salaryAmount,
          notificationField: 'lastSalaryReceived',
          notificationPayload: {
            amount: salaryAmount,
            timestamp: Date.now()
          }
        });

        if (!this._handleCashTxResult(txRes, playerName, t('alert.paySalaryFailed'))) return;

        this.renderer.showTopToast(
          t('toast.salaryPaidTitle'),
          t('toast.salaryPaidMsg', { amount: formattedSalary, name: playerName }),
          "success"
        );
      } catch (error) {
        console.error("Failed to pay salary to player:", error);
        this.renderer.showErrorAlert(t('common.error'), t('alert.paySalaryFailed'));
      }
    });
  }

  async deductPlayerExpense(playerUid, amount) {
    return this._runLocked(`expense:${playerUid}`, async () => {
      try {
        const target = await this._loadPlayerMember(playerUid);
        if (!target) return;
        const { playerName } = target;

        // Direct deduction without secondary confirmation

        await this.captureUndoSnapshot();

        const txRes = await this.firebaseService.adjustPlayerCashWithTransaction(this.state.roomCode, playerUid, {
          delta: -amount,
          minBalance: 0,
          notificationField: 'lastExpenseDeducted',
          notificationPayload: {
            amount: amount,
            timestamp: Date.now()
          }
        });

        if (!this._handleCashTxResult(txRes, playerName, t('alert.deductExpenseFailed'))) return;

        this.renderer.showTopToast(
          t('toast.expenseDeductedTitle'),
          t('toast.expenseDeductedGm', { amount: amount.toLocaleString(), name: playerName }),
          "success"
        );
      } catch (error) {
        console.error("Failed to deduct expense from player:", error);
        this.renderer.showErrorAlert(t('common.error'), t('alert.deductExpenseFailed'));
      }
    });
  }

  async payPlayerDividend(playerUid) {
    return this._runLocked(`dividend:${playerUid}`, async () => {
      try {
        const target = await this._loadPlayerMember(playerUid);
        if (!target) return;
        const { player, playerName } = target;
        const playerStocks = player.portfolio?.stocks || {};

        const dividendData = TradeService.calculatePlayerDividend(
          playerStocks, 
          this.state.boardStocks, 
          this.state.masterStocks, 
          this.state.originalCards
        );

        if (dividendData.totalDividend <= 0) {
          this.renderer.showErrorAlert(
            t('alert.noDividendTitle'),
            t('alert.noDividendPlayerMsg', { name: playerName })
          );
          return;
        }

        const formattedDividend = dividendData.totalDividend.toLocaleString('en-US');
        const confirmResult = await this.renderer.showConfirmAlert(
          t('alert.confirmDividendTitle'),
          t('alert.confirmDividendMsg', { amount: formattedDividend, name: playerName }),
          t('common.yes'),
          t('common.no')
        );

        if (!confirmResult || !confirmResult.isConfirmed) return;

        await this.captureUndoSnapshot();

        const txRes = await this.firebaseService.adjustPlayerCashWithTransaction(this.state.roomCode, playerUid, {
          delta: dividendData.totalDividend,
          notificationField: 'lastDividendReceived',
          notificationPayload: {
            amount: dividendData.totalDividend,
            timestamp: Date.now()
          }
        });

        if (!this._handleCashTxResult(txRes, playerName, t('alert.payDividendFailed'))) return;

        this.renderer.showTopToast(
          t('toast.dividendPaidTitle'),
          t('toast.dividendPaidMsg', { amount: formattedDividend, name: playerName }),
          "success"
        );
      } catch (error) {
        console.error("Failed to pay dividend to player:", error);
        this.renderer.showErrorAlert(t('common.error'), t('alert.payDividendFailed'));
      }
    });
  }

  async payAllPlayersDividend() {
    return this._runLocked('bulkDividend', async () => {
      try {
        const roomSnapshot = await this.firebaseService.getRoomStateSnapshot(this.state.roomCode);
        const roomData = roomSnapshot ? roomSnapshot.val() : null;

        if (!roomData || !roomData.members) {
          this.renderer.showErrorAlert(t('common.error'), t('alert.roomDataNotFound'));
          return;
        }

        const payoutsByUid = {};
        let totalTransferredCount = 0;
        let totalAmountPaid = 0;

        Object.entries(roomData.members).forEach(([uid, member]) => {
          const role = (member.role || '').toLowerCase();
          const name = (member.displayName || '').toUpperCase();
          if (role === 'game_master' || name === 'GM') return;

          const playerStocks = member.portfolio?.stocks || {};
          const dividendData = TradeService.calculatePlayerDividend(
            playerStocks, 
            this.state.boardStocks, 
            this.state.masterStocks, 
            this.state.originalCards
          );

          if (dividendData.totalDividend > 0) {
            payoutsByUid[uid] = dividendData.totalDividend;
            totalTransferredCount++;
            totalAmountPaid += dividendData.totalDividend;
          }
        });

        if (totalTransferredCount === 0) {
          this.renderer.showErrorAlert(
            t('alert.noDividendTitle'),
            t('alert.noDividendAllMsg')
          );
          return;
        }

        const formattedTotal = totalAmountPaid.toLocaleString('en-US');
        const confirmResult = await this.renderer.showConfirmAlert(
          t('alert.confirmBulkDividendTitle'),
          t('alert.confirmBulkDividendMsg', { count: totalTransferredCount, amount: formattedTotal }),
          t('common.yes'),
          t('common.no')
        );

        if (!confirmResult || !confirmResult.isConfirmed) return;

        await this.captureUndoSnapshot();
        const txRes = await this.firebaseService.payBulkDividendWithTransaction(
          this.state.roomCode,
          payoutsByUid,
          Date.now()
        );
        if (!txRes || !txRes.success) {
          this.renderer.showErrorAlert(t('common.error'), t('alert.payBulkDividendFailed'));
          return;
        }

        this.renderer.showTopToast(
          t('toast.bulkDividendPaidTitle'),
          t('toast.bulkDividendPaidMsg', { amount: formattedTotal, count: totalTransferredCount }),
          "success"
        );
      } catch (error) {
        console.error("Failed to pay bulk dividend to players:", error);
        this.renderer.showErrorAlert(t('common.error'), t('alert.payBulkDividendFailed'));
      }
    });
  }

  async payPlayerDebtInterest(playerUid) {
    return this._runLocked(`debtInterest:${playerUid}`, async () => {
      try {
        const target = await this._loadPlayerMember(playerUid);
        if (!target) return;
        const { player, playerName } = target;
        const playerDebt = player.portfolio?.debt || {};

        const debtInterestData = TradeService.calculatePlayerDebtInterest(playerDebt);

        if (debtInterestData.totalInterest <= 0) {
          this.renderer.showErrorAlert(
            t('alert.cannotPayInterestTitle'),
            t('alert.cannotPayInterestMsg', { name: playerName })
          );
          return;
        }

        const formattedInterest = debtInterestData.totalInterest.toLocaleString('en-US');
        const confirmResult = await this.renderer.showConfirmAlert(
          t('alert.confirmInterestTitle'),
          t('alert.confirmInterestMsg', { amount: formattedInterest, name: playerName }),
          t('common.yes'),
          t('common.no')
        );

        if (!confirmResult || !confirmResult.isConfirmed) return;

        await this.captureUndoSnapshot();

        const txRes = await this.firebaseService.adjustPlayerCashWithTransaction(this.state.roomCode, playerUid, {
          delta: debtInterestData.totalInterest,
          notificationField: 'lastDebtInterestReceived',
          notificationPayload: {
            amount: debtInterestData.totalInterest,
            timestamp: Date.now()
          }
        });

        if (!this._handleCashTxResult(txRes, playerName, t('alert.payInterestFailed'))) return;

        this.renderer.showTopToast(
          t('toast.debtInterestPaidTitle'),
          t('toast.debtInterestPaidMsg', { amount: formattedInterest, name: playerName }),
          "success"
        );
      } catch (error) {
        console.error("Failed to pay debt interest to player:", error);
        this.renderer.showErrorAlert(t('common.error'), t('alert.payInterestFailed'));
      }
    });
  }
}
