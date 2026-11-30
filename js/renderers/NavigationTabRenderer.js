/**
 * NavigationTabRenderer - Manages Market / Portfolio / Management tab visibility,
 * role-based UI controls visibility, and tab switching without duplicating tab state logic.
 * Adheres to Single Responsibility Principle (SRP).
 */
import { t } from '../services/I18nService.js';

const TAB_BASE_CLASS = 'w-1/2 flex-1 py-3 text-center text-xs sm:text-sm font-bold';
const TAB_TAIL_CLASS = 'transition-all uppercase tracking-wider';

export class NavigationTabRenderer {
  constructor() {
    this.activeTab = 'market';
  }

  _getTabElements() {
    return {
      mainNavTabs: document.getElementById('mainNavTabs'),
      tabMarketBtn: document.getElementById('tabMarketBtn'),
      tabPortBtn: document.getElementById('tabPortBtn'),
      tabMgmtBtn: document.getElementById('tabMgmtBtn'),
      marketTabContent: document.getElementById('marketTabContent'),
      portTabContent: document.getElementById('portTabContent'),
      mgmtTabContent: document.getElementById('mgmtTabContent')
    };
  }

  applyActiveTabUI(role = null) {
    const {
      tabMarketBtn,
      tabPortBtn,
      tabMgmtBtn,
      marketTabContent,
      portTabContent,
      mgmtTabContent
    } = this._getTabElements();

    if (role === 'game_master' && this.activeTab === 'portfolio') {
      this.activeTab = 'market';
    } else if (role && role !== 'game_master' && this.activeTab === 'management') {
      this.activeTab = 'market';
    }

    const activeClass = `${TAB_BASE_CLASS} tab-active ${TAB_TAIL_CLASS}`;
    const activeMgmtClass = `${TAB_BASE_CLASS} tab-active ${TAB_TAIL_CLASS} relative`;
    const inactiveClass = `${TAB_BASE_CLASS} tab-inactive ${TAB_TAIL_CLASS}`;
    const inactiveMgmtClass = `${TAB_BASE_CLASS} tab-inactive ${TAB_TAIL_CLASS} relative`;

    if (this.activeTab === 'management') {
      if (tabMarketBtn) tabMarketBtn.className = inactiveClass;
      if (tabPortBtn) tabPortBtn.className = inactiveClass;
      if (tabMgmtBtn) tabMgmtBtn.className = activeMgmtClass;
      if (marketTabContent) marketTabContent.style.display = 'none';
      if (portTabContent) portTabContent.style.display = 'none';
      if (mgmtTabContent) mgmtTabContent.style.display = 'block';
    } else if (this.activeTab === 'portfolio') {
      if (tabMarketBtn) tabMarketBtn.className = inactiveClass;
      if (tabPortBtn) tabPortBtn.className = activeClass;
      if (tabMgmtBtn) tabMgmtBtn.className = inactiveMgmtClass;
      if (marketTabContent) marketTabContent.style.display = 'none';
      if (portTabContent) portTabContent.style.display = 'block';
      if (mgmtTabContent) mgmtTabContent.style.display = 'none';
    } else {
      this.activeTab = 'market';
      if (tabMarketBtn) tabMarketBtn.className = activeClass;
      if (tabPortBtn) tabPortBtn.className = inactiveClass;
      if (tabMgmtBtn) tabMgmtBtn.className = inactiveMgmtClass;
      if (marketTabContent) marketTabContent.style.display = 'block';
      if (portTabContent) portTabContent.style.display = 'none';
      if (mgmtTabContent) mgmtTabContent.style.display = 'none';
    }
  }

  updateControlsVisibility(role, playerName, gameMode = 'advance', refs = {}) {
    const isMaster = (role === 'game_master');
    const isBasicMode = (gameMode === 'basic');
    const {
      userRoleBadge,
      editPlayerNameBtn,
      priceGrid,
      onHideRoomQr,
      onUpdateHistoryControls
    } = refs;

    if (userRoleBadge) {
      const modeLabel = isBasicMode ? ' [BASIC]' : '';
      userRoleBadge.textContent = (isMaster ? 'Game Master' : (playerName || 'Player_1')) + modeLabel;
      if (isMaster) {
        userRoleBadge.className = 'text-[10px] md:text-xs font-black tracking-widest uppercase text-red-400';
        userRoleBadge.style.cursor = 'default';
        userRoleBadge.removeAttribute('title');
        if (editPlayerNameBtn) editPlayerNameBtn.style.display = 'none';
      } else {
        userRoleBadge.className = 'text-[10px] md:text-xs font-black tracking-widest uppercase text-emerald-400 hover:underline cursor-pointer';
        userRoleBadge.title = t('market.clickEditName');
        if (editPlayerNameBtn) editPlayerNameBtn.style.display = 'inline-flex';
      }
    }

    if (priceGrid) {
      Array.from(priceGrid.querySelectorAll('.price-card')).forEach(card => {
        const controls = card.querySelector('.card-controls');
        if (controls) {
          controls.style.display = isMaster ? 'flex' : 'none';
        }
      });
    }

    const gmBatchControls = document.getElementById('gmBatchControls');
    if (gmBatchControls) {
      gmBatchControls.style.display = isMaster ? 'inline-flex' : 'none';
    }

    const roomQrBtn = document.getElementById('roomQrBtn');
    if (roomQrBtn) {
      roomQrBtn.style.display = isMaster ? 'inline-flex' : 'none';
    }
    if (!isMaster && typeof onHideRoomQr === 'function') {
      onHideRoomQr();
    }

    const gmDangerZone = document.querySelector('.danger-zone-section');
    if (gmDangerZone) {
      gmDangerZone.style.display = isMaster ? 'block' : 'none';
    }

    const playerDangerZone = document.getElementById('playerDangerZone');
    if (playerDangerZone) {
      playerDangerZone.style.display = (!isMaster) ? 'block' : 'none';
    }

    if (typeof onUpdateHistoryControls === 'function') {
      onUpdateHistoryControls(isMaster);
    }

    const {
      mainNavTabs,
      tabPortBtn,
      tabMgmtBtn,
      marketTabContent,
      portTabContent,
      mgmtTabContent
    } = this._getTabElements();
    const tradeWidget = document.querySelector('.trade-widget-section');

    if (isBasicMode) {
      if (mainNavTabs) mainNavTabs.style.setProperty('display', 'none', 'important');
      if (tradeWidget) tradeWidget.style.display = 'none';
      if (portTabContent) portTabContent.style.display = 'none';
      if (mgmtTabContent) mgmtTabContent.style.display = 'none';
      if (marketTabContent) marketTabContent.style.display = 'block';
    } else {
      if (mainNavTabs) mainNavTabs.style.setProperty('display', 'flex', 'important');
      if (tradeWidget) tradeWidget.style.display = 'block';
      if (role === 'game_master') {
        if (tabPortBtn) tabPortBtn.style.display = 'none';
        if (tabMgmtBtn) tabMgmtBtn.style.display = 'block';
      } else {
        if (tabPortBtn) tabPortBtn.style.display = 'block';
        if (tabMgmtBtn) tabMgmtBtn.style.display = 'none';
      }
      this.applyActiveTabUI(role);
    }
  }

  bindTabEvents(onTabChange, onRedrawCharts = null) {
    const { tabMarketBtn, tabPortBtn, tabMgmtBtn } = this._getTabElements();

    const activateTab = (tabName) => {
      this.activeTab = tabName;
      this.applyActiveTabUI();
      if (tabName === 'market' && typeof onRedrawCharts === 'function') {
        onRedrawCharts();
      }
      if (onTabChange) onTabChange(tabName);
    };

    if (tabMarketBtn) tabMarketBtn.addEventListener('click', () => activateTab('market'));
    if (tabPortBtn) tabPortBtn.addEventListener('click', () => activateTab('portfolio'));
    if (tabMgmtBtn) tabMgmtBtn.addEventListener('click', () => activateTab('management'));
  }
}
