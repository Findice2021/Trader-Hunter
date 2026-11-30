# กฎของโปรเจกต์ Trader Hunter (Findice Dashboard)

## 🧭 0. ภาพรวมโปรเจกต์ (Project Context)
- เว็บแอปบอร์ดเกมหุ้นหน้าเดียว (`index.html`) — **Vanilla JS ES Modules ไม่มี framework, bundler, TypeScript หรือ `package.json`** (เสิร์ฟผ่าน static HTTP server เพราะใช้ ES Modules)
- CSS: จัดเก็บใน `css/` โดยมี utility classes แบบ inline สำเร็จรูปใน `css/main.css` (**ไม่มี Tailwind build**)
- Backend & CDN: **Firebase 10.12.2 ผ่าน gstatic CDN** — Anonymous Auth (`inMemoryPersistence`), Firestore (อ่านอย่างเดียว: `games/traderHunter`, รหัสห้อง), Realtime DB (`traderHunter/boards/{room}`, `traderHunter/gameRooms/{room}`) พร้อม SweetAlert2, es-module-shims และ qrcode-generator
- การทดสอบ: `node --check <file>` และ `node --test tests/*.test.mjs`; มี `firestore.rules` และ `database.rules.json` (ไม่มี `firebase.json` ใน repo)

## 🛠️ กฎเกณฑ์การสั่ง Build และการทดสอบระบบ (Build & Testing Rules)

**การลดความถี่การทดสอบสำหรับงานขนาดเล็ก (Minor Changes Pass) ⚡**
- โปรเจกต์ไม่มี `package.json` และไม่มี `npm run build`; หากแก้เล็กน้อย (ข้อความหรือ CSS เล็กน้อย) ไม่ต้องรันชุดทดสอบเต็มทุกครั้ง แต่ถ้าแก้ JS ควรตรวจ `node --check <file>`

**การทดสอบอย่างเคร่งครัดเมื่อมีการเปลี่ยนแปลงใหญ่ (Major Changes & Refactoring Mandatory Testing) 🛠️**
- เมื่อแก้โค้ดขนาดใหญ่ Clean Code หรือ Refactor ต้องรันก่อนจบงาน:
  - `node --check <file>` ตรวจไวยากรณ์ไฟล์ JS ที่แก้ไข
  - `node --test tests/*.test.mjs` รันชุดทดสอบ Unit Tests ทั้งหมด
- **Cache-Busting & Legacy Script:** หากแก้ `css/styles.css`, `css/gm-transfer.css` หรือ `js/app.js` ให้พิจารณาอัปเดต `?v=YYYYMMDD_NN` ใน `index.html`; **ห้ามรัน `patch.js` ซ้ำ**

**ขั้นตอนการตรวจสอบผลลัพธ์การทำงาน (Execution & Result Verification Check) 🔍**
- **Plan Matching:** ตรวจว่าผลลัพธ์ตรงตามวัตถุประสงค์ที่วางไว้
- **Syntax & Test Health:** ยืนยันไม่มี Syntax Error หรือ Test Failure ใน Terminal
- **Regression Check:** ตรวจ Flow หลัก (Lobby / เข้าห้อง / `?room=` QR Invite, กระดานหุ้น / ปรับราคา / Undo-Redo, Trade & Portfolio / ตราสารหนี้, GM Management / Handover / Kick, SessionLock / Reconnect)
- **Visual Feedback Loop Verification 🔄👁️:**
  - **ต้องขออนุญาตก่อนเริ่มทำ ⚠️:** ห้ามเปิด Headless Browser แคปภาพหน้าจอ หรือรัน Visual Feedback Loop เองโดยพลการ หากจำเป็นต้องใช้ **ต้องหยุดถามผู้ใช้งานพร้อมระบุเหตุผลก่อนเสมอ**
  - เมื่อได้รับอนุญาตแล้ว: (1) แคปภาพผลลัพธ์จริง (2) ตรวจด้วย Multimodal AI เทียบกับแผน/ต้นแบบ (3) แก้ไขและตรวจซ้ำจนกว่าจะสมบูรณ์

## 🎯 1. มาตรฐานการทำงานและการพัฒนา (Development Standards)
- **Best Practices & Clean Code:** เขียนโค้ดสะอาด อ่านง่าย Production-Ready และรองรับการขยายระบบ
- **OOP & SOLID + Strict No God Object:** ยึดหลัก OOP, SOLID และ SRP อย่างเคร่งครัด ห้ามสร้าง God Object/Class ที่รวมหลายหน้าที่ไว้ด้วยกัน ให้แยก Business/Math Logic (`js/services/`, `MarketState.js`) ออกจาก Controllers, Renderers และ Repositories
- **Security First:** ป้องกัน XSS ผ่าน `js/utils/htmlUtils.js`, ตรวจ input ผ่าน `js/utils/validationUtils.js`, ใช้ `runTransaction` สำหรับการเปลี่ยนสถานะห้อง/ออเดอร์/สิทธิ์ GM แบบ Atomic, และรักษาความสอดคล้องกับ `firestore.rules` / `database.rules.json`
- **Performance:** Optimize ความเร็วโหลดและการจัดการหน่วยความจำ (Listener Cleanup)
- **Responsive Design:** รองรับทุกหน้าจอ (Mobile, Tablet, Desktop) แบบ Mobile-First
- **No Auto-Commits:** ห้ามรัน `git add` หรือ `git commit` โดยเด็ดขาด ให้ผู้ใช้งานควบคุม Version Control เองทั้งหมด
- **No Auto-Deploy:** ห้ามรัน `firebase deploy` อัตโนมัติ ให้ Deploy เฉพาะเมื่อผู้ใช้สั่งชัดเจนเท่านั้น
- **Credit Economy & Multi-Agent Restriction:** ใช้เครดิตอย่างประหยัด ไม่ใช้ Multi-agent โดยไม่จำเป็น และต้องขออนุญาตผู้ใช้ก่อนทำงานที่ใช้เครดิตสูง
- **Confirm Before Action & Ask Questions:** พูดคุย สอบถาม และยืนยันแนวทางกับผู้ใช้ก่อนลงมือทำหรือเขียนโค้ดเสมอ ห้ามคาดเดาเจตนาเอง

## 🔄 2. กฎการ Refactor โค้ด (Code Refactoring Rules)
- ทำความเข้าใจ Architecture ภาพรวมก่อน Refactor, รักษาพฤติกรรมเดิมทุกประการ, ย่อยไฟล์/โมดูลให้อ่านง่าย, และทดสอบหลัง Refactor ให้ทำงานตรงระบบเดิม 100%

## 🧹 3. Clean Code & Behavior Preservation Rules
- **Clean Code & Zero Regression:** ทุกการ Clean Code/จัดโครงสร้างใหม่ ต้องไม่กระทบพฤติกรรมเดิมหรือฟังก์ชันเดิมของระบบ และต้องตรวจสอบ/ทดสอบความถูกต้องทุกครั้งหลังลบหรือย้ายโค้ด

## 🗺️ 4. กฎการสร้างและอัปเดต CODEMAP (`.agents/CODEMAP.md`)
**การอ่าน (Read First, Read Narrow):** อ่าน `.agents/CODEMAP.md` ก่อนเริ่มงานทุกครั้งแล้วเปิดเฉพาะไฟล์/ส่วนที่เกี่ยวข้อง ห้ามอ่านโฟลเดอร์/ไฟล์ที่ยกเว้น (`Assets/**`, `.git/`, `patch.js`, และห้ามเปิด `css/main.css` ทั้งไฟล์ให้ใช้ grep แทน; ส่วน `index.html` ให้ grep `id="..."`) หากพบข้อมูลขาด/ไม่ตรงโค้ดจริงให้แก้ CODEMAP ให้ตรงก่อนจบงาน
**การสร้าง (เมื่อยังไม่มี/เก่า):** สำรวจจาก `index.html` → `js/app.js` → controllers / renderers / repositories / services เป็นตัวชี้ 1 บรรทัดต่อไฟล์ (ไม่คัดลอกโค้ด/ไม่ใส่เลขบรรทัด, ไฟล์ใหญ่ใช้ `~N`) ครอบคลุม Stack, คำสั่ง, Boot Flow, ตาราง Feature→View→Logic, Firestore/RTDB paths, storage keys, Conventions, โฟลเดอร์ที่ไม่ต้องอ่าน
**การอัปเดต (ทำก่อนจบงาน ไม่ต้องรอสั่ง):** อัปเดตเฉพาะบรรทัดที่เปลี่ยนเมื่อเพิ่ม/ลบ/ย้ายไฟล์, เพิ่ม/ลบ feature/tab, เปลี่ยนหน้าที่ไฟล์, Firestore/RTDB path, API endpoint, storage key, `window.*`, คำสั่ง test/dependency หรือขนาดไฟล์ใหญ่; ยืนยันไฟล์มีอยู่จริงก่อนเขียน และแจ้งผู้ใช้สั้นๆ ท้ายงาน (อยู่ใต้กฎ No Auto-Commits)

## 🎨 5. กฎการจัดการ Style และ CSS (CSS & Styling Rules)
- **รวมไฟล์ใน `css/`:** เก็บไฟล์ CSS ทั้งหมดใน `css/` แล้ว `@import` ผ่าน `css/styles.css` และ `css/main.css` (สไตล์เฉพาะ iOS รวมศูนย์ที่ `css/ios-compat.css`); Style ใหม่ให้แยกไฟล์ใน `css/` แล้ว `@import`
- **Strict No White Borders:** ห้ามใส่กรอบสีขาวหรือเส้นขอบสว่าง (`border-white`, `border-slate-700`, เส้นขอบขาวใส) ให้ใช้ Background Tint หรือความโปร่งแสงแทน
- **ห้ามเปิด `css/main.css` ทั้งไฟล์:** มี utility classes แบบ inline ต่อกันเป็นบรรทัดยาวมาก ให้ใช้ grep ค้นหาคลาสแทน

## 🌐 6. กฎการจัดการ API, Firebase และ Realtime Sync
- **Centralized Config:** ตั้งค่า Firebase, API Endpoints และ Timeout ไว้ที่ `js/config/apiConfig.js` (`FIREBASE_CONFIG`, `API_ENDPOINTS`, `NETWORK_TIMEOUTS`) และค่าคงที่เกมที่ `js/config/gameConfig.js` เท่านั้น ห้าม Hardcode กระจาย
- **Facade + SRP Repositories:** การเข้าถึง Firebase ต้องผ่าน `js/FirebaseService.js` (Facade) ที่ delegate ไปยัง `js/repositories/` ตามโดเมน (`Board`, `Room`, `RoomMaintenance`, `SessionRegistry`, `Trading`, `Governance`) ห้ามเรียก Firebase SDK ตรงจาก Controller/Renderer
- **Timeouts, Caching & Resilience:** กำกับ Timeout (`NETWORK_TIMEOUTS` + `js/utils/asyncUtils.js`), ใช้ `sessionStorage` cache (`traderHunter_roomCodes`, TTL 10 นาที), มี Fallback เมื่อดึง Public IP ไม่สำเร็จ, และใช้ `runTransaction` คู่ `SessionLockService`/`AppLifecycleService` (`ensureConnection()`)

## 🍎 7. กฎการรองรับระบบ iOS / Safari / WebKit (iOS Compatibility Rules)
- **Viewport & Safe Area:** `index.html` ต้องมี `viewport-fit=cover`, `theme-color`, `format-detection` (`telephone=no`); Layout หลัก, `#toastContainer`, `.iab-guide-banner`, fallback banner และ Modal ต้องเว้น `env(safe-area-inset-*)` และใช้ `100dvh` คู่ fallback `100%`/`100svh`
- **Input & Virtual Keyboard:** บน iOS/Touch (`@supports (-webkit-touch-callout: none)` และ `@media (pointer: coarse)`) ห้ามตั้ง `font-size` ของ `<input>`, `<select>`, `<textarea>` ต่ำกว่า `16px`; ระบุ `inputmode`, `autocapitalize`, `autocorrect`, `spellcheck`, `enterkeyhint`; Modal ที่มี input ต้องเลื่อนได้ (`max-height` + `overflow-y: auto`) และรีเซ็ต `window.scrollTo(0, 0)` หลังปิดคีย์บอร์ดในหน้า Lobby
- **CSS & WebKit Touch Standards:** ห้ามใช้ `background-attachment: fixed` (ใช้ `scroll`); ใส่ `-webkit-backdrop-filter` คู่ `backdrop-filter` และ `-webkit-user-select` คู่ `user-select`; ใส่ `touch-action: manipulation` และ `-webkit-tap-highlight-color: transparent`; ครอบ `:hover` ด้วย `@media (hover: hover)`; ห้ามรวม selector สมัยใหม่ (เช่น `:has()`) กับ fallback ในกฎเดียว; รวมสไตล์ iOS ไว้ใน `css/ios-compat.css`
- **Audio & Media Policy:** ปลดล็อกเสียงบน iOS ด้วย transient user activation (`touchend`, `pointerup`, `click`, `keydown`) เท่านั้น ใช้ Web Audio API หรือ `<audio>` (`playsInline`) ที่ `muted = true` ระหว่าง unlock และ re-arm listener ได้หากติด `NotAllowedError`
- **Clipboard, Storage & Lifecycle:** คัดลอกผ่าน `ClipboardService` (มี fallback `textarea` `readonly` + `setSelectionRange`), ครอบ `localStorage`/`sessionStorage` ด้วย `try/catch`, ตรวจ iPadOS 13+ (`/Macintosh/i` + `navigator.maxTouchPoints > 1`), และปลุกการเชื่อมต่อ (`ensureConnection()`) ผ่าน `visibilitychange` / `pageshow` / `focus` พร้อมกันยิงซ้ำ

## 🧩 8. ข้อกำหนดเฉพาะของสถาปัตยกรรม (Architecture Conventions)
- **Facade & Sub-modules (SRP):** Logic จริงอยู่ในไฟล์ย่อย (`controllers/{lobby,board,room,sync,trade}/`, `renderers/`, `repositories/`, `services/`) ส่วน `FirebaseService`, `MarketController`, `MarketRenderer` เป็น Facade; เพิ่มคำสั่ง DB ใหม่ให้เขียนใน repository ที่ตรงโดเมนแล้วเพิ่ม delegate ใน `js/FirebaseService.js`
- **Pure Business / Math Logic:** ตรรกะที่ไม่แตะ DOM ให้เขียนใน `services/` (`TradeService`, `MarketMathService`, `GMHandoverService`, `PlayerKickService`) และ `MarketState.js`
- **DOM ID Integrity:** Controllers/Renderers ผูก DOM ด้วย `document.getElementById` ตรงๆ — ก่อนเปลี่ยนหรือลบ `id="..."` ใน `index.html` ต้อง grep หาจุดใช้งานใน `js/` ก่อนเสมอ
