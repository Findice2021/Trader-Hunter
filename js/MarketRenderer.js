import { ChartRenderer } from './renderers/ChartRenderer.js';
import { PortfolioRenderer } from './renderers/PortfolioRenderer.js';
import { CardGridRenderer } from './renderers/CardGridRenderer.js';
import { ModalsRenderer } from './renderers/ModalsRenderer.js';
import { RoomQrModalRenderer } from './renderers/RoomQrModalRenderer.js';
import { NavigationTabRenderer } from './renderers/NavigationTabRenderer.js';
import { LobbyViewRenderer } from './renderers/LobbyViewRenderer.js';

/**
 * MarketRenderer - Main Facade Renderer coordinating Canvas Charts, Portfolio UI,
 * Stock Card Grid, Navigation Tabs, Lobby View, and Modals modules.
 */
export class MarketRenderer {
  constructor() {
    this.pageShell = document.querySelector('.page-shell');
    this.priceGrid = document.getElementById('priceGrid');
    this.sectorPills = document.getElementById('sectorPills');
    this.sizePills = document.getElementById('sizePills');
    this.sortPriceBtn = document.getElementById('sortPriceBtn');
    this.sortBetaBtn = document.getElementById('sortBetaBtn');
    this.sortSectorBtn = document.getElementById('sortSectorBtn');
    this.resetBtn = document.getElementById('resetBtn');
    this.resetMarketBtn = document.getElementById('resetMarketBtn');
    this.resetRoomDataBtn = document.getElementById('resetRoomDataBtn');
    
    // Lobby Screen Elements
    this.lobbyScreen = document.getElementById('lobbyScreen');
    this.lobbyForm = document.getElementById('lobbyForm');
    this.roomCodeInput = document.getElementById('roomCodeInput');
    this.joinRoomBtn = document.getElementById('joinRoomBtn');
    this.lobbyCheckingIndicator = document.getElementById('lobbyCheckingIndicator');
    this.appLoadingOverlay = document.getElementById('appLoadingOverlay');
    this.appLoadingStatus = document.getElementById('appLoadingStatus');

    // Role & Room Controller Elements
    this.roleController = document.getElementById('roleController');
    this.userRoleBadge = document.getElementById('userRoleBadge');
    this.userRoomCodeBadge = document.getElementById('userRoomCodeBadge');
    this.roomMembersBadge = document.getElementById('roomMembersBadge');
    this.spectatorToggleBtn = document.getElementById('spectatorToggleBtn');

    // Pending Orders UI Elements
    this.gmPendingOrdersSection = document.getElementById('gmPendingOrdersSection');
    this.gmPendingOrdersBody = document.getElementById('gmPendingOrdersBody');
    this.gmPlayerSalarySection = document.getElementById('gmPlayerSalarySection');
    this.gmPlayerSalaryBody = document.getElementById('gmPlayerSalaryBody');
    this.openFinanceModalBtn = document.getElementById('openFinanceModalBtn');
    this.financeModal = document.getElementById('financeModal');
    this.closeFinanceModalBtn = document.getElementById('closeFinanceModalBtn');
    this.confirmFinanceModalBtn = document.getElementById('confirmFinanceModalBtn');
    this.financeAmountInput = document.getElementById('financeAmountInput');
    this.financeAmountContainer = document.getElementById('financeAmountContainer');
    this.financePresetBtns = document.querySelectorAll('.finance-preset-btn');
    this.financeCustomBtn = document.getElementById('financeCustomBtn');
    this.financePlayerList = document.getElementById('financePlayerList');
    this.gmPlayerDividendSection = document.getElementById('gmPlayerDividendSection');
    this.gmPlayerDividendBody = document.getElementById('gmPlayerDividendBody');
    this.gmPlayerDebtInterestSection = document.getElementById('gmPlayerDebtInterestSection');
    this.gmPlayerDebtInterestBody = document.getElementById('gmPlayerDebtInterestBody');
    this.payAllDividendBtn = document.getElementById('payAllDividendBtn');
    this.debtTableBody = document.getElementById('debtTableBody');
    this.playerPendingOrdersBody = document.getElementById('playerPendingOrdersBody');

    // Sub-renderers following Single Responsibility Principle
    this.modalsRenderer = new ModalsRenderer();
    this.roomQrModalRenderer = new RoomQrModalRenderer();
    this.chartRenderer = new ChartRenderer(this);
    this.portfolioRenderer = new PortfolioRenderer();
    this.navigationTabRenderer = new NavigationTabRenderer();
    this.lobbyViewRenderer = new LobbyViewRenderer({
      lobbyScreen: this.lobbyScreen,
      pageShell: this.pageShell,
      lobbyForm: this.lobbyForm,
      roomCodeInput: this.roomCodeInput,
      joinRoomBtn: this.joinRoomBtn,
      lobbyCheckingIndicator: this.lobbyCheckingIndicator,
      appLoadingOverlay: this.appLoadingOverlay,
      appLoadingStatus: this.appLoadingStatus
    });
    this.cardGridRenderer = new CardGridRenderer(
      this.priceGrid,
      this.sectorPills,
      this.sortPriceBtn,
      this.sortBetaBtn,
      null,
      this.sortSectorBtn,
      this.modalsRenderer.confirmModal
    );
  }

  get activeTab() {
    return this.navigationTabRenderer.activeTab;
  }
  set activeTab(val) {
    this.navigationTabRenderer.activeTab = val;
  }

  // --- Getters for Modals & Dialog Elements (100% Backward Compatibility) ---
  get confirmResetRoomModal() { return this.modalsRenderer.confirmResetRoomModal; }
  get roleSelectionModal() { return this.modalsRenderer.roleSelectionModal; }
  get roleOptGMBtn() { return this.modalsRenderer.roleOptGMBtn; }
  get roleOptPlayerBtn() { return this.modalsRenderer.roleOptPlayerBtn; }
  get roleOptCloseBtn() { return this.modalsRenderer.roleOptCloseBtn; }
  get playerNameModal() { return this.modalsRenderer.playerNameModal; }
  get playerNameInput() { return this.modalsRenderer.playerNameInput; }
  get playerNameErrorText() { return this.modalsRenderer.playerNameErrorText; }
  get playerNameConfirmBtn() { return this.modalsRenderer.playerNameConfirmBtn; }
  get playerNameCloseBtn() { return this.modalsRenderer.playerNameCloseBtn; }
  get playerNameModalTitle() { return this.modalsRenderer.playerNameModalTitle; }
  get playerNameModalSubtitle() { return this.modalsRenderer.playerNameModalSubtitle; }
  get editPlayerNameBtn() { return this.modalsRenderer.editPlayerNameBtn; }
  get gameModeSelectionModal() { return this.modalsRenderer.gameModeSelectionModal; }
  get gameModeBasicBtn() { return this.modalsRenderer.gameModeBasicBtn; }
  get gameModeAdvanceBtn() { return this.modalsRenderer.gameModeAdvanceBtn; }
  get gameModeCloseBtn() { return this.modalsRenderer.gameModeCloseBtn; }
  get waitingForGMModal() { return this.modalsRenderer.waitingForGMModal; }
  get waitingCloseBtn() { return this.modalsRenderer.waitingCloseBtn; }
  get waitingResetRoomBtn() { return this.modalsRenderer.waitingResetRoomBtn; }
  get waitingRoomCodeBadge() { return this.modalsRenderer.waitingRoomCodeBadge; }
  get roomFullModal() { return this.modalsRenderer.roomFullModal; }
  get roomFullOkBtn() { return this.modalsRenderer.roomFullOkBtn; }
  get invalidRoomModal() { return this.modalsRenderer.invalidRoomModal; }
  get invalidRoomCodeText() { return this.modalsRenderer.invalidRoomCodeText; }
  get invalidRoomOkBtn() { return this.modalsRenderer.invalidRoomOkBtn; }
  get confirmModal() { return this.modalsRenderer.confirmModal; }
  get gmTransferModal() { return this.modalsRenderer.gmTransferModal; }
  get gmTransferClaimBtn() { return this.modalsRenderer.gmTransferClaimBtn; }
  get gmTransferDeclineBtn() { return this.modalsRenderer.gmTransferDeclineBtn; }
  get openTransferGmModalBtn() { return this.modalsRenderer.openTransferGmModalBtn; }
  get gmDirectTransferModal() { return this.modalsRenderer.gmDirectTransferModal; }
  get gmTransferPlayerList() { return this.modalsRenderer.gmTransferPlayerList; }
  get confirmDirectTransferBtn() { return this.modalsRenderer.confirmDirectTransferBtn; }
  get cancelDirectTransferBtn() { return this.modalsRenderer.cancelDirectTransferBtn; }
  get closeDirectTransferModalBtn() { return this.modalsRenderer.closeDirectTransferModalBtn; }
  get openKickPlayerModalBtn() { return this.modalsRenderer.openKickPlayerModalBtn; }
  get kickPlayerModal() { return this.modalsRenderer.kickPlayerModal; }
  get kickPlayerList() { return this.modalsRenderer.kickPlayerList; }
  get confirmKickPlayerBtn() { return this.modalsRenderer.confirmKickPlayerBtn; }
  get cancelKickPlayerBtn() { return this.modalsRenderer.cancelKickPlayerBtn; }
  get closeKickPlayerModalBtn() { return this.modalsRenderer.closeKickPlayerModalBtn; }
  get selectedKickPlayerUid() { return this.modalsRenderer.selectedKickPlayerUid; }
  set selectedKickPlayerUid(val) { this.modalsRenderer.selectedKickPlayerUid = val; }
  get currentKickEligiblePlayers() { return this.modalsRenderer.currentKickEligiblePlayers; }
  set currentKickEligiblePlayers(val) { this.modalsRenderer.currentKickEligiblePlayers = val; }
  get onKickPlayerConfirmCallback() { return this.modalsRenderer.onKickPlayerConfirmCallback; }
  set onKickPlayerConfirmCallback(val) { this.modalsRenderer.onKickPlayerConfirmCallback = val; }

  showLobby() {
    this.lobbyViewRenderer.showLobby(() => {
      this.hidePlayerNameModal();
      this.hideRoomQrModal();
      if (this.portfolioRenderer) {
        this.portfolioRenderer.resetAnimationState();
      }
    });
  }

  setAppLoadingStatus(message) {
    this.lobbyViewRenderer.setAppLoadingStatus(message);
  }

  showAppLoading(message = null) {
    this.lobbyViewRenderer.showAppLoading(message);
  }

  hideAppLoading(fadeDurationMs) {
    this.lobbyViewRenderer.hideAppLoading(fadeDurationMs);
  }

  showDashboard() {
    this.lobbyViewRenderer.showDashboard();
  }

  /**
   * Sets lobby form into animated Checking... state, toggling join button and checking indicator.
   * @param {boolean} isChecking
   */
  setLobbyChecking(isChecking, customText = null) {
    this.lobbyViewRenderer.setLobbyChecking(isChecking, customText);
  }

  updateRoomCodeDisplay(roomCode) {
    if (this.userRoomCodeBadge) {
      this.userRoomCodeBadge.textContent = roomCode ? roomCode.toUpperCase() : '-';
    }
    if (this.waitingRoomCodeBadge) {
      this.waitingRoomCodeBadge.textContent = roomCode ? roomCode.toUpperCase() : '-';
    }
  }

  updateRoomMembersDisplay(memberCount) {
    if (!this.roomMembersBadge) return;
    this.roomMembersBadge.textContent = `${memberCount}`;
    this.roomMembersBadge.className = 'text-[10px] md:text-xs font-black tracking-widest uppercase text-purple-400';
  }

  updateRoomMembersUI(members = {}) {
    const memberCount = Object.values(members || {}).length;
    this.updateRoomMembersDisplay(memberCount);
  }

  updateControlsVisibility(role, playerName, gameMode = 'advance') {
    this.navigationTabRenderer.updateControlsVisibility(role, playerName, gameMode, {
      userRoleBadge: this.userRoleBadge,
      editPlayerNameBtn: this.editPlayerNameBtn,
      priceGrid: this.priceGrid,
      onHideRoomQr: () => this.hideRoomQrModal(),
      onUpdateHistoryControls: (isMaster) => this.updateHistoryControlsUI(isMaster)
    });
  }

  updateSpectatorButtonUI(isSpectating) {
    if (this.userRoleBadge) {
      if (isSpectating) {
        this.userRoleBadge.textContent = 'Game Master (Spectating)';
        this.userRoleBadge.className = 'text-[10px] md:text-xs font-black tracking-widest uppercase text-orange-400';
      } else {
        this.userRoleBadge.textContent = 'Game Master';
        this.userRoleBadge.className = 'text-[10px] md:text-xs font-black tracking-widest uppercase text-red-400';
      }
    }
  }

  updateHistoryControlsUI(isMaster, canUndo = null, canRedo = null) {
    const historyControls = document.getElementById('historyControls');
    const undoBtn = document.getElementById('undoActionBtn');
    const redoBtn = document.getElementById('redoActionBtn');

    const showUndo = (canUndo !== null) ? canUndo : (this.state ? this.state.canUndo() : false);
    const showRedo = (canRedo !== null) ? canRedo : (this.state ? this.state.canRedo() : false);

    if (historyControls) {
      historyControls.style.display = (isMaster && (showUndo || showRedo)) ? 'flex' : 'none';
    }
    if (undoBtn) {
      undoBtn.style.display = (isMaster && showUndo) ? 'inline-flex' : 'none';
    }
    if (redoBtn) {
      redoBtn.style.display = (isMaster && showRedo) ? 'inline-flex' : 'none';
    }
  }

  bindTabEvents(onTabChange) {
    this.navigationTabRenderer.bindTabEvents(onTabChange, () => {
      this.chartRenderer.redrawOpenCharts(this.priceGrid);
    });
  }

  // --- Lobby Helpers ---
  clearRoomCodeSlots() {
    this.lobbyViewRenderer.clearRoomCodeSlots();
  }

  triggerShakeCodeBox() {
    this.lobbyViewRenderer.triggerShakeCodeBox();
  }

  // --- Card Grid Delegations ---
  renderGrid(cards) { this.cardGridRenderer.renderGrid(cards); }
  updateCardValue(card, price, direction, prevPrice, shouldAnimate = true) { this.cardGridRenderer.updateCardValue(card, price, direction, prevPrice, shouldAnimate); }
  clearAllCardAnimations(cards) { this.cardGridRenderer.clearAllCardAnimations(cards); }
  applyBetaColors(cards) { this.cardGridRenderer.applyBetaColors(cards); }
  applyPriceColors(cards, boardStocks, masterStocks, initialPrices) { this.cardGridRenderer.applyPriceColors(cards, boardStocks, masterStocks, initialPrices); }
  calculateBetaColor(beta) { return this.cardGridRenderer.calculateBetaColor(beta); }
  updateSortButtonsUI(sortStates) { this.cardGridRenderer.updateSortButtonsUI(sortStates); }
  updateSectorPillsUI(selectedSectors) { this.cardGridRenderer.updateSectorPillsUI(selectedSectors); }
  updateSizePillsUI(selectedSizes) { this.cardGridRenderer.updateSizePillsUI(selectedSizes); }
  ensureViewGraphButtons() { this.cardGridRenderer.ensureViewGraphButtons(); }

  // --- Modals & Popups Delegations ---
  openConfirmModal() { this.modalsRenderer.openConfirmModal(); }
  closeConfirmModal() { this.modalsRenderer.closeConfirmModal(); }
  openConfirmResetRoomModal() { this.modalsRenderer.openConfirmResetRoomModal(); }
  closeConfirmResetRoomModal() { this.modalsRenderer.closeConfirmResetRoomModal(); }
  showErrorAlert(title, text) { this.modalsRenderer.showErrorAlert(title, text); }
  showSuccessAlert(title, text) { this.modalsRenderer.showSuccessAlert(title, text); }
  showConfirmAlert(title, text, confirmText = 'Confirm', cancelText = 'Cancel') { return this.modalsRenderer.showConfirmAlert(title, text, confirmText, cancelText); }
  showAutoDismissModal(title, text, duration = 3500) { return this.modalsRenderer.showAutoDismissModal(title, text, duration); }
  showTopToast(title, message, type = 'success', duration = 3800) { this.modalsRenderer.showTopToast(title, message, type, duration); }

  showInvalidRoomModal(code) {
    this.clearRoomCodeSlots();
    return this.modalsRenderer.showInvalidRoomModal(code, () => {
      this.clearRoomCodeSlots();
      if (this.roomCodeInput) {
        this.roomCodeInput.focus();
      }
    });
  }

  showRoomFullModal(customMessage = null) { return this.modalsRenderer.showRoomFullModal(customMessage); }
  showGMTransferModal(onClaim, onDecline) { this.modalsRenderer.showGMTransferModal(onClaim, onDecline); }
  hideGMTransferModal() { this.modalsRenderer.hideGMTransferModal(); }
  showDirectTransferModal(players = [], onConfirm = null) { this.modalsRenderer.showDirectTransferModal(players, onConfirm); }
  hideDirectTransferModal() { this.modalsRenderer.hideDirectTransferModal(); }
  isKickPlayerModalOpen() { return this.modalsRenderer.isKickPlayerModalOpen(); }
  updateKickPlayerList(players = []) { this.modalsRenderer.updateKickPlayerList(players); }
  showKickPlayerModal(players = [], onConfirm = null) { this.modalsRenderer.showKickPlayerModal(players, onConfirm); }
  hideKickPlayerModal() { this.modalsRenderer.hideKickPlayerModal(); }
  showTransferProfileModal(offline, online, onConfirm) { this.modalsRenderer.showTransferProfileModal(offline, online, onConfirm); }
  hideTransferProfileModal() { this.modalsRenderer.hideTransferProfileModal(); }
  showPlayerNameModal(options = {}) { this.modalsRenderer.showPlayerNameModal(options); }
  hidePlayerNameModal() { this.modalsRenderer.hidePlayerNameModal(); }
  showPlayerNameError(message) { this.modalsRenderer.showPlayerNameError(message); }

  // --- GM Invite QR Modal Delegations ---
  showRoomQrModal(inviteUrl, roomCode, onCopy) { this.roomQrModalRenderer.show(inviteUrl, roomCode, onCopy); }
  hideRoomQrModal() { this.roomQrModalRenderer.hide(); }

  // --- Chart Rendering Delegations ---
  drawCardChart(canvas, history, activeIndex = -1) { this.chartRenderer.drawCardChart(canvas, history, activeIndex); }
  bindTimelineEvents(canvas, chartContainer, startPrice, beta) { this.chartRenderer.bindTimelineEvents(canvas, chartContainer, startPrice, beta); }
  toggleCardChart(card, history, startPrice, beta) { this.chartRenderer.toggleCardChart(card, history, startPrice, beta); }

  // --- Portfolio & Orders Delegations ---
  updatePortfolioUI(stats, portfolio, boardStocks, pendingOrders = {}, userUid = null) { 
    this.portfolioRenderer.updatePortfolioUI(stats, portfolio, boardStocks, pendingOrders, userUid); 
  }
  updateGMPendingOrdersUI(orders, onApprove, onReject, members = {}) { this.portfolioRenderer.updateGMPendingOrdersUI(this.gmPendingOrdersBody, orders, onApprove, onReject, members); }
  updateGMPlayerSalaryUI(members, onPaySalary) { 
    this.portfolioRenderer.updateGMPlayerSalaryUI(this.gmPlayerSalaryBody, members, onPaySalary); 
  }
  updateGMPlayerExpenseModalUI(members, onSelectionChange, selectedUid = null) {
    this.portfolioRenderer.updateGMPlayerExpenseModalUI(this.financePlayerList, members, onSelectionChange, selectedUid);
  }
  updateGMPlayerDividendUI(members, boardStocks = {}, masterStocks = {}, originalCards = [], onPayDividend = null) { 
    this.portfolioRenderer.updateGMPlayerDividendUI(this.gmPlayerDividendBody, members, boardStocks, masterStocks, originalCards, onPayDividend); 
  }
  updatePlayerPendingOrdersUI(orders, uid) { this.portfolioRenderer.updatePlayerPendingOrdersUI(orders, uid); }
  updateDebtInstrumentsUI(debtData, onInvestDebt = null, onRedeemDebt = null) {
    this.portfolioRenderer.updateDebtInstrumentsUI(this.debtTableBody, debtData, onInvestDebt, onRedeemDebt);
  }
  updateGMPlayerDebtInterestUI(members, onPayDebtInterest = null) {
    this.portfolioRenderer.updateGMPlayerDebtInterestUI(this.gmPlayerDebtInterestBody, members, onPayDebtInterest);
  }
}
