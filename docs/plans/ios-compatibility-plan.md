# แผนปรับปรุงความเข้ากันได้สำหรับระบบ iOS (Safari / iPadOS / In-App Browser)

**วันที่:** 2026-11-24  
**ขอบเขต:** HTML, CSS, JavaScript Services/Controllers และกฎมาตรฐานโปรเจกต์ (`.agents/AGENTS.md`, `.agents/CODEMAP.md`)

---

## 1. สรุปปัญหาที่ตรวจพบ
1. **Viewport & Safe Area (`index.html`, CSS, JS Toast/Banner)**
   - ขาด `viewport-fit=cover`, `theme-color`, `apple-mobile-web-app-*` และ `format-detection: telephone=no` (กัน iOS แปลงรหัสห้อง/ตัวเลขเป็นลิงก์โทรออก)
   - ยังไม่ได้เว้น `env(safe-area-inset-*)` ใน `#lobbyScreen`, `.page-shell`, `.apple-modal-overlay`, `.iab-guide-banner`, `#toastContainer`, และ `#unsupportedBrowserBanner`
2. **Input & Virtual Keyboard (`index.html`, `css/portfolio.css`, `css/modal.css`, `LobbyInputHandler.js`)**
   - `.form-input` ใช้ `font-size: 13px` ซึ่งต่ำกว่า `16px` ทำให้ iOS Safari ซูมหน้าจออัตโนมัติเมื่อโฟกัส
   - ขาด attributes ช่วยคีย์บอร์ด iOS (`autocapitalize`, `autocorrect`, `spellcheck`, `inputmode`, `enterkeyhint`)
   - Modal บนจอเล็ก/แนวนอน/ตอนเปิดคีย์บอร์ดยังไม่มี `max-height` + `overflow-y: auto` และ `#financeModal` ใช้ `min-w-[320px]`
   - `#lobbyScreen` อาจค้าง scroll drift หลังปิดคีย์บอร์ด
3. **CSS & WebKit Rendering (`css/flat-theme.css`, `css/lobby.css`, `css/modal.css`, `css/market.css`, `css/portfolio.css`)**
   - `background-attachment: fixed` ใน `css/flat-theme.css` ก่อบั๊กภาพพื้นหลังซูมแตกบน iOS Safari
   - `:has()` ใน `css/lobby.css` ถูกวางร่วมกับ `.lobby-keyboard-active` ทำให้ Safari < 15.4 ทิ้ง rule ทั้งบล็อก
   - บางจุดขาด `-webkit-backdrop-filter`, `-webkit-user-select`, `-webkit-overflow-scrolling: touch`, `position: -webkit-sticky`, `touch-action: manipulation`
4. **JavaScript Runtime บน iOS WebKit**
   - `SoundService.js`: ใช้ `touchstart` (`{ once: true }`) ปลดล็อกเสียง ซึ่ง WebKit ไม่นับเป็น transient user activation และสั่ง `play()` + `pause()` ทันทีโดยไม่ mute
   - `RoomInviteController.js` & `InAppBrowserService.js`: Clipboard fallback ยังไม่รองรับ iOS Safari (`readOnly` + `setSelectionRange`) และ `InAppBrowserService` ยังไม่ตรวจจับ iPadOS 13+ (`Macintosh` + `maxTouchPoints > 1`)
   - `AppLifecycleService.js`: ยังไม่ปลุก Firebase connection (`ensureConnection()`) ให้ฝั่ง GM หลังพักหน้าจอ และไม่มี lock กันยิงซ้ำเมื่อ `visibilitychange` / `focus` / `pageshow` ทำงานติดกัน
   - `DragScrollService.js`: เรียก `sessionStorage` โดยไม่มี `try/catch`
   - `ChartRenderer.js`: ไม่จำกัด `devicePixelRatio` สูงสุด และผูก listener ซ้ำได้เมื่อเปิดปิดกราฟหลายรอบ

---

## 2. รายการแก้ไขตามแผน
1. **HTML (`index.html`)**: เพิ่ม meta tags สำหรับ iOS, attributes ของ `#roomCodeInput` / `#financeAmountInput` / `#playerNameInput`, และอัปเดต cache-bust `?v=20261124_01`
2. **CSS (`css/ios-compat.css`, `css/main.css`, `css/flat-theme.css`, `css/lobby.css`)**:
   - สร้าง `css/ios-compat.css` และ `@import` ใน `css/main.css` รวม Safe Area, anti-auto-zoom (`>= 16px` บน iOS/touch), WebKit prefixes, modal scrolling, และ `touch-action: manipulation`
   - เปลี่ยน `background-attachment: scroll !important;` ใน `css/flat-theme.css`
   - แยก `#lobbyScreen.lobby-keyboard-active main` ออกจาก `:has()` ใน `css/lobby.css`
3. **JS Services & Controllers**:
   - สร้าง `js/services/ClipboardService.js` และนำไปใช้ใน `RoomInviteController.js` และ `InAppBrowserService.js`
   - ปรับ `InAppBrowserService.js`, `SoundService.js`, `AppLifecycleService.js`, `DragScrollService.js`, `ToastNotificationService.js`, `BrowserSupportService.js`, `LobbyInputHandler.js`, `ChartRenderer.js`
4. **Documentation & Rules (`.agents/AGENTS.md`, `.agents/CODEMAP.md`)**:
   - เพิ่มหัวข้อ **7. กฎการรองรับระบบ iOS / Safari / WebKit (iOS Compatibility Rules)** ใน `.agents/AGENTS.md`
   - อัปเดต `.agents/CODEMAP.md` ให้ตรงกับไฟล์ที่เพิ่มใหม่

---

## 3. การตรวจสอบ
- ตรวจสอบ syntax ด้วย `node --check` กับไฟล์ JS ที่แก้ไขและสร้างใหม่ทุกไฟล์
- รัน Node ES-module self-check ทดสอบ `InAppBrowserService`, `AppLifecycleService`, `SoundService`, `ClipboardService`, `DragScrollService`
- ตรวจสอบ `git status` โดยไม่มีการ commit หรือ deploy
