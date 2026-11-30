import { TradeService, DEBT_INSTRUMENTS } from '../../services/TradeService.js';
import { t } from '../../services/I18nService.js';

/**
 * OrderSubmissionHandler - Handles validation and submission of Stock and Debt orders.
 */
export class OrderSubmissionHandler {
  constructor(state, renderer, firebaseService) {
    this.state = state;
    this.renderer = renderer;
    this.firebaseService = firebaseService;
    this._isSubmittingStockOrder = false;
    this._inFlightDebtKeys = new Set();
  }

  validateOrderSubmission(orderType, symbol) {
    if (orderType === 'SELL') {
      const userPortfolio = this.state.portfolio ? (this.state.portfolio.stocks || {}) : {};
      const ownedCount = Object.keys(userPortfolio).filter(sym => userPortfolio[sym] && userPortfolio[sym].volume > 0).length;
      if (ownedCount === 0 || !symbol) {
        this.renderer.showErrorAlert(t('alert.noStocksOwnedTitle'), t('alert.noStocksOwnedMsg'));
        return false;
      }
    }
    if (!symbol) {
      this.renderer.showErrorAlert(t('alert.invalidSelectionTitle'), t('alert.invalidSelectionMsg'));
      return false;
    }
    return true;
  }

  async handleStockOrderSubmission(orderType, symbol, elements, updateEstimatedCost) {
    if (this._isSubmittingStockOrder) return;

    const vol = 1;

    if (!this.validateOrderSubmission(orderType, symbol)) return;

    const stock = this.state.boardStocks[symbol];
    const user = this.firebaseService.getCurrentUser();
    if (!stock || !user) return;

    this._isSubmittingStockOrder = true;
    const submitBtn = elements?.submitOrderBtn || null;
    if (submitBtn) submitBtn.disabled = true;

    try {
      // Server-Side Verification: Check if player actually exists in active room on server
      const memberCheck = await this.firebaseService.verifyPlayerExistsOnServer(this.state.roomCode, user.uid);
      if (!memberCheck.exists) {
        this.renderer.showErrorAlert(t('alert.memberNotFoundTitle'), t('alert.memberNotFoundMsg'));
        return;
      }

      const currentPrice = stock.value;
      const currentCash = this.state.portfolio?.cash ?? 0;
      const currentStocks = { ...(this.state.portfolio?.stocks || {}) };

      const { effectiveAvailableCash } = TradeService.calculateAvailableCash(
        currentCash, 
        this.state.pendingOrders, 
        user.uid
      );

      if (orderType === 'BUY' && effectiveAvailableCash < currentPrice) {
        this.renderer.showErrorAlert(
          t('alert.insufficientFundsTitle'),
          t('alert.insufficientCashOrder', {
            cash: effectiveAvailableCash.toLocaleString(),
            price: currentPrice.toLocaleString()
          })
        );
        return;
      }

      if (orderType === 'SELL') {
        const holding = currentStocks[symbol];
        if (!holding || holding.volume < vol) {
          const userVol = holding ? holding.volume : 0;
          this.renderer.showErrorAlert(
            t('alert.insufficientSharesTitle'),
            t('alert.insufficientSharesOrder', {
              symbol,
              vol: userVol.toLocaleString()
            })
          );
          return;
        }
      }

      await this.processOrderSubmit(user, orderType, symbol, vol, currentPrice, elements, updateEstimatedCost);
    } finally {
      this._isSubmittingStockOrder = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async processOrderSubmit(user, orderType, symbol, vol, currentPrice, elements, updateEstimatedCost) {
    try {
      const orderId = TradeService.generateOrderId();
      const orderPath = `pendingOrders/${orderId}`;
      const username = this.state.playerName || 'Player_1';

      const newOrder = {
        id: orderId,
        uid: user.uid,
        username,
        type: orderType,
        symbol,
        volume: vol,
        price: currentPrice,
        createdAt: Date.now()
      };

      try {
        await this.firebaseService.updateRoom(this.state.roomCode, {
          [orderPath]: newOrder
        });
      } catch (updateErr) {
        console.warn("[OrderSubmissionHandler] updateRoom failed, falling back to addPendingOrder:", updateErr);
        await this.firebaseService.addPendingOrder(this.state.roomCode, orderId, newOrder);
      }

      if (!this.state.pendingOrders) this.state.pendingOrders = {};
      this.state.pendingOrders[orderId] = newOrder;

      const stats = this.state.getPortfolioStats();
      this.renderer.updatePortfolioUI(stats, this.state.portfolio, this.state.boardStocks, this.state.pendingOrders, user.uid);
      this.renderer.updatePlayerPendingOrdersUI(this.state.pendingOrders, user.uid);

      this.renderer.showTopToast(
        t('toast.orderSubmittedTitle'),
        t('toast.orderSubmittedStock', { type: orderType, symbol }),
        "success"
      );

      if (elements && elements.tradeStockSelect) {
        elements.tradeStockSelect.value = '';
        if (elements.dropdownSelectedContent) {
          elements.dropdownSelectedContent.innerHTML = `<span class="text-gray-500">${t('portfolio.selectStock')}</span>`;
        }
      }
      if (typeof updateEstimatedCost === 'function') {
        updateEstimatedCost();
      }

    } catch (error) {
      console.error("Order processing error:", error);
      this.renderer.showErrorAlert(t('common.error'), t('alert.submitOrderFailed'));
    }
  }

  async submitDebtOrder(type, instrumentKey) {
    const config = DEBT_INSTRUMENTS[instrumentKey];
    if (!config) return;

    const lockKey = `${type}:${instrumentKey}`;
    if (this._inFlightDebtKeys.has(lockKey)) return;
    this._inFlightDebtKeys.add(lockKey);

    try {
      const user = this.firebaseService.getCurrentUser();
      if (!user) {
        this.renderer.showErrorAlert(t('alert.authErrorTitle'), t('alert.authRequiredMsg'));
        return;
      }

      // Server-Side Verification: Check if player actually exists in active room on server
      const memberCheck = await this.firebaseService.verifyPlayerExistsOnServer(this.state.roomCode, user.uid);
      if (!memberCheck.exists) {
        this.renderer.showErrorAlert(t('alert.memberNotFoundTitle'), t('alert.memberNotFoundMsg'));
        return;
      }

      const playerName = this.state.playerName || user.displayName || 'Player';
      const currentCash = this.state.portfolio?.cash ?? 20000;
      const currentDebt = this.state.portfolio?.debt ?? {};

      if (type === 'INVEST') {
        const availableCashObj = TradeService.calculateAvailableCash(currentCash, this.state.pendingOrders, user.uid);
        if (availableCashObj.effectiveAvailableCash < config.unitPrice) {
          this.renderer.showErrorAlert(
            t('alert.insufficientFundsTitle'),
            t('alert.insufficientCashDebt', { name: config.name, price: config.unitPrice.toLocaleString('en-US') })
          );
          return;
        }
      } else if (type === 'REDEEM') {
        const currentVol = Number(currentDebt[instrumentKey] || 0);
        if (currentVol < 1) {
          this.renderer.showErrorAlert(t('alert.cannotRedeemTitle'), t('alert.cannotRedeemMsg', { name: config.name }));
          return;
        }
      }

      const orderId = TradeService.generateOrderId();
      const orderData = {
        id: orderId,
        uid: user.uid,
        username: playerName,
        category: 'DEBT',
        type: type,
        instrumentKey: instrumentKey,
        symbol: config.name,
        price: config.unitPrice,
        unitPrice: config.unitPrice,
        volume: 1,
        totalAmount: config.unitPrice,
        status: 'PENDING',
        timestamp: Date.now()
      };

      try {
        try {
          await this.firebaseService.updateRoom(this.state.roomCode, {
            [`pendingOrders/${orderId}`]: orderData
          });
        } catch (updateErr) {
          console.warn("[OrderSubmissionHandler] updateRoom failed, falling back to addPendingOrder:", updateErr);
          await this.firebaseService.addPendingOrder(this.state.roomCode, orderId, orderData);
        }

        if (!this.state.pendingOrders) this.state.pendingOrders = {};
        this.state.pendingOrders[orderId] = orderData;

        const stats = this.state.getPortfolioStats();
        this.renderer.updatePortfolioUI(stats, this.state.portfolio, this.state.boardStocks, this.state.pendingOrders, user.uid);
        this.renderer.updatePlayerPendingOrdersUI(this.state.pendingOrders, user.uid);

        this.renderer.showTopToast(
          t('toast.orderSubmittedTitle'),
          t('toast.orderSubmittedDebt', { type, name: config.name }),
          "info"
        );
      } catch (err) {
        console.error("Failed to submit debt order:", err);
        this.renderer.showErrorAlert(t('common.error'), t('alert.submitDebtFailed'));
      }
    } finally {
      this._inFlightDebtKeys.delete(lockKey);
    }
  }
}
