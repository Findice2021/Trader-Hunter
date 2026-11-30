/**
 * InAppBrowserService.js
 * บริการตรวจจับและจัดการ In-App Browser (LINE, Facebook, Instagram, Messenger)
 * ช่วยนำทางผู้ใช้ไปยังเบราว์เซอร์หลัก (Safari / Chrome) เพื่อความเสถียรสูงสุดในการเล่นเกม
 */
import { ClipboardService } from './ClipboardService.js';
import { escapeHtml } from '../utils/htmlUtils.js';
import { i18n, t } from './I18nService.js';

export class InAppBrowserService {
  constructor() {
    this.ua = typeof navigator !== 'undefined' ? (navigator.userAgent || navigator.vendor || (typeof window !== 'undefined' && window.opera) || '') : '';
    this.detection = this.detect();
  }

  detect() {
    const ua = this.ua;
    const isLine = /Line/i.test(ua);
    const isFacebook = /FBAN|FBAV|FB_IAB/i.test(ua);
    const isInstagram = /Instagram/i.test(ua);
    const isOtherIAB = /Twitter|BytedanceWebview|TikTok|Snapchat|MicroMessenger/i.test(ua);
    const isAndroid = /Android/i.test(ua);
    const isIPadOS = /Macintosh/i.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1;
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || isIPadOS;

    let appName = '';
    if (isLine) appName = 'LINE';
    else if (isFacebook) appName = 'Facebook';
    else if (isInstagram) appName = 'Instagram';
    else if (isOtherIAB) appName = 'In-App Browser';

    return {
      isInApp: isLine || isFacebook || isInstagram || isOtherIAB,
      isLine,
      isFacebook,
      isInstagram,
      isAndroid,
      isIOS,
      appName
    };
  }

  init() {
    if (!this.detection.isInApp) {
      return;
    }

    // 1. จัดการกรณี LINE: บังคับเปิดเบราว์เซอร์ภายนอกอัตโนมัติด้วย ?openExternalBrowser=1
    if (this.detection.isLine) {
      const url = new URL(window.location.href);
      if (url.searchParams.get('openExternalBrowser') !== '1') {
        try {
          if (!sessionStorage.getItem('th_line_redirect_attempted')) {
            sessionStorage.setItem('th_line_redirect_attempted', '1');
            url.searchParams.set('openExternalBrowser', '1');
            window.location.replace(url.toString());
            return;
          }
        } catch (e) {
          // หาก sessionStorage โดนบล็อก ให้ข้ามไปแสดงแบนเนอร์แทน
        }
      }
    }

    // 2. ตรวจสอบว่าผู้ใช้เคยกดปิดแบนเนอร์ในเซสชันนี้หรือไม่
    try {
      if (sessionStorage.getItem('th_iab_banner_dismissed') === '1') {
        return;
      }
    } catch (e) {}

    // 3. แสดงแบนเนอร์แนะนำผู้ใช้
    this.renderBanner();
  }

  renderBanner() {
    if (document.getElementById('iabGuideBanner')) {
      return;
    }

    const banner = document.createElement('div');
    banner.id = 'iabGuideBanner';
    banner.className = 'iab-guide-banner';
    banner.setAttribute('role', 'alert');

    const isAndroid = this.detection.isAndroid;
    const isIOS = this.detection.isIOS;
    const appName = this.detection.appName || t('iab.defaultApp');

    // สร้าง Intent URL พร้อม browser_fallback_url เพื่อรองรับ Android หลายยี่ห้อ (ไม่ผูกแค่ Chrome)
    const currentUrl = window.location.href;
    const scheme = (window.location.protocol || 'https:').replace(':', '') || 'https';
    const fallbackUrl = encodeURIComponent(currentUrl);
    const chromeIntentUrl = `intent://${window.location.host}${window.location.pathname}${window.location.search}#Intent;scheme=${scheme};S.browser_fallback_url=${fallbackUrl};end`;
    const safeAppName = escapeHtml(appName);
    const safeChromeIntentUrl = escapeHtml(chromeIntentUrl);

    let actionBtnHtml = '';
    if (isAndroid) {
      actionBtnHtml = `
        <a href="${safeChromeIntentUrl}" class="iab-btn-primary" id="iabOpenChromeBtn">
          ${t('iab.openChrome')}
        </a>
        <button type="button" class="iab-btn-secondary" id="iabCopyLinkBtn">
          ${t('iab.copyLink')}
        </button>
      `;
    } else {
      actionBtnHtml = `
        <button type="button" class="iab-btn-primary" id="iabCopyLinkBtn">
          ${t('iab.copyLink')}
        </button>
      `;
    }

    banner.innerHTML = `
      <div class="iab-content">
        <div class="iab-icon-box">
          <svg xmlns="http://www.w3.org/2000/svg" style="width: 20px; height: 20px;" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <div class="iab-text-area">
          <div class="iab-title">
            ${t('iab.openedVia', { appName: safeAppName })}
          </div>
          <p class="iab-desc">
            ${isIOS ? t('iab.descIos') : t('iab.descOther')}
          </p>
        </div>
        <div class="iab-actions">
          ${actionBtnHtml}
          <button type="button" class="iab-btn-close" id="iabDismissBtn" aria-label="${escapeHtml(t('iab.dismissAria'))}">
            <svg xmlns="http://www.w3.org/2000/svg" style="width: 18px; height: 18px;" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>
    `;

    document.body.prepend(banner);
    document.body.classList.add('has-iab-banner');

    // Event listener สำหรับปุ่มคัดลอกลิงก์
    const copyBtn = document.getElementById('iabCopyLinkBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const copied = await ClipboardService.copyText(currentUrl);
        if (copied) {
          copyBtn.textContent = t('iab.copied');
          setTimeout(() => {
            if (copyBtn) copyBtn.textContent = t('iab.copyLink');
          }, 2500);
        } else {
          copyBtn.textContent = t('iab.copyFailed');
        }
      });
    }

    const unsubIab = i18n.onChange(() => {
      const currentBanner = document.getElementById('iabGuideBanner');
      if (!currentBanner) return;
      const titleEl = currentBanner.querySelector('.iab-title');
      const descEl = currentBanner.querySelector('.iab-desc');
      const openChromeEl = document.getElementById('iabOpenChromeBtn');
      const copyLinkEl = document.getElementById('iabCopyLinkBtn');
      const dismissEl = document.getElementById('iabDismissBtn');
      if (titleEl) titleEl.textContent = t('iab.openedVia', { appName: this.detection.appName || t('iab.defaultApp') });
      if (descEl) descEl.innerHTML = isIOS ? t('iab.descIos') : t('iab.descOther');
      if (openChromeEl) openChromeEl.textContent = t('iab.openChrome');
      if (copyLinkEl) copyLinkEl.textContent = t('iab.copyLink');
      if (dismissEl) dismissEl.setAttribute('aria-label', t('iab.dismissAria'));
    });

    // Event listener สำหรับปุ่มปิดแบนเนอร์
    const dismissBtn = document.getElementById('iabDismissBtn');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', () => {
        unsubIab();
        document.body.classList.remove('has-iab-banner');
        banner.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
        banner.style.opacity = '0';
        banner.style.transform = 'translateY(-100%)';
        setTimeout(() => {
          if (banner.parentNode) {
            banner.parentNode.removeChild(banner);
          }
        }, 260);

        try {
          sessionStorage.setItem('th_iab_banner_dismissed', '1');
        } catch (e) {}
      });
    }
  }
}
