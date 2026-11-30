import { TradeService } from '../services/TradeService.js';
import { escapeHtml } from '../utils/htmlUtils.js';
import { t } from '../services/I18nService.js';

/**
 * ManagementTablesRenderer - Dedicated renderer responsible for GM Management tab tables
 * including GM Pending Orders queue, Player Salary payouts, Player Dividend payouts,
 * and Debt Interest payouts.
 * Adheres to Single Responsibility Principle (SRP).
 */
export class ManagementTablesRenderer {
  /**
   * Renders the GM Pending Orders table with Approve & Reject action buttons.
   */
  updateGMPendingOrdersUI(gmPendingOrdersBody, orders = {}, onApprove = null, onReject = null, members = {}) {
    if (!gmPendingOrdersBody) return;
    
    const orderList = Object.values(orders || {}).filter(order => {
      if (!order) return false;
      if (members && Object.keys(members).length > 0) {
        if (!order.uid || !members[order.uid]) {
          return false;
        }
      }
      return true;
    });
    const badgeEl = document.getElementById('gmPendingBadge');
    const tabMgmtBadge = document.getElementById('tabMgmtBadge');
    
    if (badgeEl) {
      if (orderList.length > 0) {
        badgeEl.style.setProperty('display', 'inline-block', 'important');
      } else {
        badgeEl.style.setProperty('display', 'none', 'important');
      }
    }

    if (tabMgmtBadge) {
      if (orderList.length > 0) {
        tabMgmtBadge.style.setProperty('display', 'inline-block', 'important');
      } else {
        tabMgmtBadge.style.setProperty('display', 'none', 'important');
      }
    }

    if (orderList.length === 0) {
      gmPendingOrdersBody.innerHTML = `
        <tr>
          <td colspan="6" class="p-4 text-center text-gray-500">${escapeHtml(t('management.noPendingOrders'))}</td>
        </tr>
      `;
      return;
    }
    
    let html = '';
    orderList.forEach(order => {
      const formattedProposedPrice = (order.price || order.unitPrice || 0).toLocaleString('en-US');
      const typeUpper = String(order.type || '').toUpperCase();
      let actionColor = 'text-gray-300 font-bold';
      if (typeUpper === 'BUY') {
        actionColor = 'text-positive font-bold';
      } else if (typeUpper === 'SELL') {
        actionColor = 'text-negative font-bold';
      } else if (typeUpper === 'INVEST') {
        actionColor = 'text-invest font-bold';
      } else if (typeUpper === 'REDEEM') {
        actionColor = 'text-redeem font-bold';
      }
      
      const safeOrderId = escapeHtml(order.id);
      const safeUsername = escapeHtml(order.username || 'Player');
      const safeType = escapeHtml(order.type);
      const safeSymbol = escapeHtml(order.symbol);

      html += `
        <tr class="border-b border-gray-800 hover:bg-gray-850" data-order-id="${safeOrderId}">
          <td class="p-3 text-center align-middle table-col-center"><div class="flex items-center justify-center gap-2 h-full"><button class="gm-approve-btn">${escapeHtml(t('management.approveBtn'))}</button><button class="gm-reject-btn">${escapeHtml(t('management.rejectBtn'))}</button></div></td>
          <td class="p-3 font-semibold text-white align-middle text-left table-col-left">${safeUsername}</td>
          <td class="p-3 ${actionColor} align-middle text-left table-col-left">${safeType}</td>
          <td class="p-3 font-bold text-yellow-500 align-middle text-left table-col-left">${safeSymbol}</td>
          <td class="p-3 align-middle text-center table-col-center font-mono">${(order.volume || 1).toLocaleString('en-US')}</td>
          <td class="p-3 text-gray-400 align-middle text-center table-col-center font-mono">${formattedProposedPrice}</td>
        </tr>
      `;
    });
    gmPendingOrdersBody.innerHTML = html;

    const rows = gmPendingOrdersBody.querySelectorAll('tr[data-order-id]');
    rows.forEach(row => {
      const orderId = row.getAttribute('data-order-id');
      const approveBtn = row.querySelector('.gm-approve-btn');
      const rejectBtn = row.querySelector('.gm-reject-btn');
      
      if (approveBtn) {
        approveBtn.addEventListener('click', () => {
          if (onApprove) onApprove(orderId);
        });
      }
      
      if (rejectBtn) {
        rejectBtn.addEventListener('click', () => {
          if (onReject) onReject(orderId);
        });
      }
    });
  }

  /**
   * Renders the GM Player Salary table.
   */
  updateGMPlayerSalaryUI(gmPlayerSalaryBody, members, onPaySalary) {
    if (!gmPlayerSalaryBody) return;

    const memberList = Object.entries(members || {}).filter(([uid, member]) => {
      if (!member) return false;
      const role = (member.role || '').toLowerCase();
      const name = (member.displayName || '').toUpperCase();
      return role !== 'game_master' && name !== 'GM';
    });

    if (memberList.length === 0) {
      gmPlayerSalaryBody.innerHTML = `
        <tr>
          <td colspan="3" class="p-4 text-center text-gray-500">${escapeHtml(t('management.noPlayers'))}</td>
        </tr>
      `;
      return;
    }

    let html = '';
    memberList.forEach(([uid, member]) => {
      const cash = member.portfolio?.cash ?? 20000;
      const formattedCash = cash.toLocaleString('en-US');
      const safeUid = escapeHtml(uid);
      const safeName = escapeHtml(member.displayName || 'Player');

      html += `
        <tr class="border-b border-gray-800 hover:bg-gray-850" data-player-uid="${safeUid}">
          <td class="p-3 text-center align-middle"><div class="flex items-center justify-center"><button type="button" class="gm-salary-btn" data-uid="${safeUid}" title="${escapeHtml(t('management.salaryBtnTitle', { amount: '10,000' }))}">${escapeHtml(t('management.salaryBtn', { amount: '10,000' }))}</button></div></td>
          <td class="p-3 font-semibold text-white align-middle text-center"><div class="flex items-center justify-center">${(member.online !== false) ? `<span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background-color: #10b981; margin-right: 8px;" title="${escapeHtml(t('management.onlineTitle'))}"></span>` : `<span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background-color: #ef4444; margin-right: 8px;" title="${escapeHtml(t('management.offlineTitle'))}"></span>`}${safeName}</div></td>
          <td class="p-3 text-emerald-400 font-semibold align-middle text-center font-mono">${formattedCash}</td>
        </tr>
      `;
    });

    gmPlayerSalaryBody.innerHTML = html;

    const salaryBtns = gmPlayerSalaryBody.querySelectorAll('.gm-salary-btn');
    salaryBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const playerUid = btn.getAttribute('data-uid');
        if (onPaySalary && playerUid) {
          onPaySalary(playerUid);
        }
      });
    });
  }

  updateGMPlayerExpenseModalUI(financePlayerList, members, onSelectionChange = null, selectedUid = null) {
    if (!financePlayerList) return;

    const memberList = Object.entries(members || {}).filter(([uid, member]) => {
      if (!member) return false;
      const role = (member.role || '').toLowerCase();
      const name = (member.displayName || '').toUpperCase();
      return role !== 'game_master' && name !== 'GM';
    });

    if (memberList.length === 0) {
      financePlayerList.innerHTML = `
        <div class="kick-player-empty">${escapeHtml(t('management.noPlayers'))}</div>
      `;
      return;
    }

    // Preserve selection
    const hasCallback = typeof onSelectionChange === 'function';
    let currentSelectedUid = selectedUid !== null ? selectedUid : (this.selectedFinancePlayerUid || null);
    let selectedUserStillExists = false;
    financePlayerList.innerHTML = '';

    memberList.forEach(([uid, member]) => {
      const cash = member.portfolio?.cash ?? 20000;
      const formattedCash = cash.toLocaleString('en-US');
      const safeInitial = escapeHtml((member.displayName || 'P').charAt(0).toUpperCase());
      const safeName = escapeHtml(member.displayName || 'Player');

      const item = document.createElement('div');
      item.className = 'kick-player-item';
      if (uid === currentSelectedUid) {
        item.classList.add('selected');
        selectedUserStillExists = true;
      }
      item.dataset.uid = uid;

      item.innerHTML = `
        <div class="kick-player-info">
          <div class="kick-player-avatar">${safeInitial}</div>
          <div>
            <div class="kick-player-name">${safeName}</div>
            <div class="kick-player-stats">${escapeHtml(t('management.cashLabel'))} ${formattedCash}</div>
          </div>
        </div>
        <div class="kick-player-radio-indicator"></div>
      `;

      item.addEventListener('click', () => {
        if (hasCallback) {
          onSelectionChange(uid, { item, financePlayerList });
          return;
        }
        const amountContainer = document.getElementById('financeAmountContainer');
        const confirmBtn = document.getElementById('confirmFinanceModalBtn');
        const amountInput = document.getElementById('financeAmountInput');

        if (this.selectedFinancePlayerUid === uid) {
          financePlayerList.querySelectorAll('.kick-player-item').forEach(el => el.classList.remove('selected'));
          this.selectedFinancePlayerUid = null;
          if (amountContainer) amountContainer.style.display = 'none';
          if (confirmBtn) {
            confirmBtn.disabled = true;
            confirmBtn.style.opacity = '0.5';
            confirmBtn.style.cursor = 'not-allowed';
          }
        } else {
          financePlayerList.querySelectorAll('.kick-player-item').forEach(el => el.classList.remove('selected'));
          item.classList.add('selected');
          this.selectedFinancePlayerUid = uid;
          if (amountContainer) amountContainer.style.display = 'block';
          document.querySelectorAll('.finance-preset-btn').forEach(b => b.classList.remove('active-preset'));
          const customBtn = document.getElementById('financeCustomBtn');
          if (customBtn) customBtn.classList.remove('active-custom');
          if (amountInput) {
            amountInput.style.display = 'none';
            amountInput.value = '';
          }
          if (confirmBtn) {
            confirmBtn.disabled = true;
            confirmBtn.style.opacity = '0.5';
            confirmBtn.style.cursor = 'not-allowed';
          }
        }
      });

      financePlayerList.appendChild(item);
    });

    // If the selected user left the room, hide the input and disable button
    if (currentSelectedUid && !selectedUserStillExists) {
      if (hasCallback) {
        onSelectionChange(null, { cleared: true, financePlayerList });
        return;
      }
      this.selectedFinancePlayerUid = null;
      const amountContainer = document.getElementById('financeAmountContainer');
      const confirmBtn = document.getElementById('confirmFinanceModalBtn');
      if (amountContainer) amountContainer.style.display = 'none';
      if (confirmBtn) {
        confirmBtn.disabled = true;
        confirmBtn.style.opacity = '0.5';
        confirmBtn.style.cursor = 'not-allowed';
      }
    }
  }

  /**
   * Renders the GM Player Dividend table.
   */
  updateGMPlayerDividendUI(gmPlayerDividendBody, members, boardStocks = {}, masterStocks = {}, originalCards = [], onPayDividend = null) {
    if (!gmPlayerDividendBody) return;

    const memberList = Object.entries(members || {}).filter(([uid, member]) => {
      if (!member) return false;
      const role = (member.role || '').toLowerCase();
      const name = (member.displayName || '').toUpperCase();
      return role !== 'game_master' && name !== 'GM';
    });

    if (memberList.length === 0) {
      gmPlayerDividendBody.innerHTML = `
        <tr>
          <td colspan="3" class="p-4 text-center text-gray-500">${escapeHtml(t('management.noPlayers'))}</td>
        </tr>
      `;
      return;
    }

    let html = '';
    memberList.forEach(([uid, member]) => {
      const stocks = member.portfolio?.stocks || {};

      const dividendData = TradeService.calculatePlayerDividend(stocks, boardStocks, masterStocks, originalCards);
      
      const sizeCounts = { S: 0, M: 0, L: 0 };
      if (dividendData.breakdown && dividendData.breakdown.length > 0) {
        dividendData.breakdown.forEach(item => {
          const sz = String(item.size || 'M').toUpperCase();
          if (sizeCounts[sz] !== undefined) {
            sizeCounts[sz] += Number(item.volume || 0);
          }
        });
      }

      const activeParts = [];
      ['S', 'M', 'L'].forEach(sizeKey => {
        if (sizeCounts[sizeKey] > 0) {
          activeParts.push(`${sizeKey}: ${sizeCounts[sizeKey]}`);
        }
      });

      let holdingsSummaryText = '';
      if (activeParts.length > 0) {
        holdingsSummaryText = `<span class="text-gray-300 font-medium">${activeParts.join(', ')}</span>`;
      } else {
        holdingsSummaryText = `<span class="text-gray-500 italic">${escapeHtml(t('management.noStocksHeld'))}</span>`;
      }

      const hasDividend = dividendData.totalDividend > 0;
      const dividendBtnState = hasDividend ? '' : 'opacity-40';
      const formattedDividend = dividendData.totalDividend.toLocaleString('en-US');
      const safeUid = escapeHtml(uid);
      const safeName = escapeHtml(member.displayName || 'Player');

      html += `
        <tr class="border-b border-gray-800 hover:bg-gray-850" data-player-uid="${safeUid}">
          <td class="p-3 text-center align-middle"><div class="flex items-center justify-center"><button type="button" class="gm-dividend-btn ${dividendBtnState}" data-uid="${safeUid}" title="${escapeHtml(t('management.dividendBtnTitle', { amount: formattedDividend }))}">${escapeHtml(t('management.dividendBtn', { amount: formattedDividend }))}</button></div></td>
          <td class="p-3 font-semibold text-white align-middle text-center">${safeName}</td>
          <td class="p-3 align-middle text-center">${holdingsSummaryText}</td>
        </tr>
      `;
    });

    gmPlayerDividendBody.innerHTML = html;

    const dividendBtns = gmPlayerDividendBody.querySelectorAll('.gm-dividend-btn');
    dividendBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const playerUid = btn.getAttribute('data-uid');
        if (onPayDividend && playerUid) {
          onPayDividend(playerUid);
        }
      });
    });
  }

  /**
   * Renders the GM Player Debt Interest table.
   */
  updateGMPlayerDebtInterestUI(gmPlayerDebtInterestBody, members, onPayDebtInterest = null) {
    if (!gmPlayerDebtInterestBody) return;

    const memberList = Object.entries(members || {}).filter(([uid, member]) => {
      if (!member) return false;
      const role = (member.role || '').toLowerCase();
      const name = (member.displayName || '').toUpperCase();
      return role !== 'game_master' && name !== 'GM';
    });

    if (memberList.length === 0) {
      gmPlayerDebtInterestBody.innerHTML = `
        <tr>
          <td colspan="3" class="p-4 text-center text-gray-500">${escapeHtml(t('management.noPlayers'))}</td>
        </tr>
      `;
      return;
    }

    let html = '';
    memberList.forEach(([uid, member]) => {
      const debt = member.portfolio?.debt || {};
      const debtInterestData = TradeService.calculatePlayerDebtInterest(debt);

      let debtHoldingsText = '';
      if (debtInterestData.breakdown && debtInterestData.breakdown.length > 0) {
        const parts = debtInterestData.breakdown.map(item => `${item.volume}x ${item.name}`);
        debtHoldingsText = `<span class="text-gray-300 font-medium">${parts.join(', ')}</span>`;
      } else {
        debtHoldingsText = `<span class="text-gray-500 italic">${escapeHtml(t('management.noDebtHeld'))}</span>`;
      }

      const hasInterest = debtInterestData.totalInterest > 0;
      const interestBtnState = hasInterest ? '' : 'opacity-40';
      const formattedInterest = debtInterestData.totalInterest.toLocaleString('en-US');
      const safeUid = escapeHtml(uid);
      const safeName = escapeHtml(member.displayName || 'Player');

      html += `
        <tr class="border-b border-gray-800 hover:bg-gray-850" data-player-uid="${safeUid}">
          <td class="p-3 text-center align-middle"><div class="flex items-center justify-center"><button type="button" class="gm-debt-interest-btn ${interestBtnState}" data-uid="${safeUid}" title="${escapeHtml(t('management.interestBtnTitle', { amount: formattedInterest }))}">${escapeHtml(t('management.interestBtn', { amount: formattedInterest }))}</button></div></td>
          <td class="p-3 font-semibold text-white align-middle text-center">${safeName}</td>
          <td class="p-3 align-middle text-center">${debtHoldingsText}</td>
        </tr>
      `;
    });

    gmPlayerDebtInterestBody.innerHTML = html;

    const btns = gmPlayerDebtInterestBody.querySelectorAll('.gm-debt-interest-btn');
    btns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const playerUid = btn.getAttribute('data-uid');
        if (onPayDebtInterest && playerUid) {
          onPayDebtInterest(playerUid);
        }
      });
    });
  }
}
