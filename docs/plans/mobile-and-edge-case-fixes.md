# แผนแก้ไขจุดเสี่ยงตามพฤติกรรมผู้เล่นและอุปกรณ์ (Android / iOS / Desktop)

> **สถานะการดำเนินการ (อัปเดต 2026-11-29):** ดำเนินการครบทั้ง **4 Phases (18 จุดเสี่ยง)** ตามทางเลือก **A (`maxPlayers` + `#roomFullModal`)** เรียบร้อยแล้ว (`database.rules.json` แก้ไขใน repo แล้ว ยังไม่ได้ `firebase deploy`) — เวอร์ชันแคชล่าสุด: `20261129_03`

## ภาพรวม
แผนงานนี้จัดทำขึ้นจากการตรวจสอบโค้ดและ Flow การทำงานจริงของแอป **Trader Hunter (Findice Dashboard)** เพื่อปิดจุดเสี่ยงทั้งหมด **18 จุด** (แบ่งเป็น **วิกฤต/ต้องแก้ด่วน 7 จุด**, **ควรแก้ 7 จุด**, **ปรับปรุงเพิ่มเติม 4 จุด**) ครอบคลุมอุปกรณ์ **iOS (Safari/WebKit)**, **Android (Chrome/Samsung Internet/IME)**, **In-App Browser (LINE / Facebook / Instagram)** และ **Desktop**

- แนวทางหลัก: ยึดโครงสร้างสถาปัตยกรรมเดิม (Facade + SRP Repositories / Services / Controllers / Renderers), แก้ไขเฉพาะจุดด้วยโค้ดที่เล็กและปลอดภัยที่สุด, และคงพฤติกรรมเกมเดิมที่ถูกต้องไว้ครบถ้วน
- ข้อจำกัดการดำเนินงาน: **ห้าม** รัน `git add`, `git commit`, `firebase deploy` หรือเปิด Headless Browser โดยไม่ได้รับอนุญาตจากผู้ใช้ก่อน

---

## ประเด็นที่ต้องยืนยันกับผู้ใช้ก่อนลงมือแก้ไข (Open Decisions)
1. **ข้อ 13 — การจำกัดจำนวนผู้เล่นต่อห้อง (`maxPlayers`):**
   - ปัจจุบัน `roomSettings.maxPlayers` (ค่าเริ่มต้น `5` จาก `GAME_CONFIG.DEFAULT_MAX_PLAYERS`) และ `#roomFullModal` / `showRoomFullModal()` ถูกสร้างไว้ในโค้ด แต่ยังไม่มีการเช็กบังคับจำนวนผู้เล่นใน `joinRoomWithTransaction` และ `LobbySessionCoordinator`
   - **ตัวเลือกที่ต้องยืนยัน:**
     - **ทางเลือก A (แนะนำ):** เปิดใช้งานการตรวจสอบ `maxPlayers` จริง (นับเฉพาะ `role === 'player'` หรือสมาชิกทั้งหมดที่ไม่ใช่ `returning player`) แล้วแสดง `#roomFullModal` เมื่อห้องเต็ม
     - **ทางเลือก B:** ไม่จำกัดจำนวนผู้เล่นต่อห้อง และถอดโค้ด `#roomFullModal` / `maxPlayers` ที่ไม่ได้ใช้งานออก (ลด Dead Code)
2. **ข้อ 7 — การ Deploy Firebase Security Rules (`database.rules.json`):**
   - แผนนี้จะแก้ไขไฟล์ `database.rules.json` ใน repo และทดสอบตรรกะที่เกี่ยวข้องให้สมบูรณ์เท่านั้น **จะไม่รัน `firebase deploy` อัตโนมัติ** จนกว่าผู้ใช้จะสั่งชัดเจน

ตอบคำถาม
1. เลือกแนวทาง B

---

## Phase 1: จุดวิกฤตด้านข้อมูล ความถูกต้องของเกม และสิทธิ์ (Must Fix — ข้อ 1, 2, 3, 4, 7, 14)

### 1.1 แก้ปัญหา Clock Skew มือถือเวลาไม่ตรงลบห้องกลางเกม (ข้อ 1) `[iOS / Android / All]`
- **สาเหตุ:** การสร้างและเช็กหมดอายุห้อง (`expiresAt`) พึ่งพา `Date.now()` ของแต่ละเครื่อง ทำให้มือถือที่ตั้งเวลาล่วงหน้าลบห้องทั้งห้องทิ้งทันที (`RoomCountdownController` เรียก `deleteRoomData`, และ `LobbySessionCoordinator` / `RoomMaintenanceRepository.garbageCollectExpiredRooms` ลบห้องจากเวลาของเครื่องเดียว)
- **ไฟล์ที่แก้ไข:**
  - `js/repositories/RoomRepository.js`: เพิ่ม state `serverTimeOffsetMs = 0` และ listener `.info/serverTimeOffset` (ผูกแบบปลอดภัยเมื่อ `realtimeDb` พร้อมใช้งาน) พร้อมเมธอด `getServerNow()` ที่คืน `Date.now() + this.serverTimeOffsetMs` (fallback เป็น `Date.now()` เมื่อ offline หรือใน unit test)
  - `js/FirebaseService.js`: เพิ่ม delegate `getServerNow()` ชี้ไปยัง `this.roomRepo.getServerNow()` (รองรับ fallback หากยังไม่ init)
  - `js/controllers/lobby/RoomSetupService.js`: ใช้ `this.firebaseService.getServerNow()` (แทน `Date.now()`) ตอนกำหนด `expiresAt`
  - `js/controllers/sync/RoomCountdownController.js`:
    - ใช้ `getServerNow()` ทั้งตอนสร้าง `expiresAt` ใน `syncExpiration()` และคำนวณ `remainingMs = expiresAt - getServerNow()` ใน `startRoomCountdownTimer()`
    - ใน `handleRoomExpired()`: จำกัดให้เรียก `deleteRoomData(roomCode)` เฉพาะเมื่อ `this.state.role === 'game_master'` หรือเมื่อ `getServerNow() >= this.roomExpiresAt` (สำหรับกรณีห้องหมดอายุจริงเท่านั้น) ป้องกันไม่ให้ client ที่เวลาเพี้ยนลบห้องแทนผู้เล่นอื่น
  - `js/controllers/lobby/LobbySessionCoordinator.js`: ใช้ `getServerNow()` เทียบ `expiresAt <= now` แทน `Date.now()`
  - `js/repositories/RoomMaintenanceRepository.js`: ใช้ `getServerNow()` ใน `garbageCollectExpiredRooms()` แทน `Date.now()` เพื่อไม่ให้เครื่องที่เวลาเพี้ยนลบห้องที่ยังไม่หมดอายุขณะเปิดหน้า Lobby

### 1.2 แก้ปุ่ม "ยกเลิก (Cancel)" ในหน้ายืนยัน Reset ห้องตอนรอ GM ยังลบห้องทิ้ง (ข้อ 2) `[All Devices]`
- **สาเหตุ:** `AlertModalService.showConfirmAlert()` คืน `{ isConfirmed: false }` ซึ่งเป็น truthy object แต่ `LobbyDialogCoordinator.js` บรรทัด 335 เช็กแค่ `if (!confirmed) return;`
- **ไฟล์ที่แก้ไข:**
  - `js/controllers/lobby/LobbyDialogCoordinator.js` (`L335`): เปลี่ยนเป็น `if (!confirmed || !confirmed.isConfirmed) return;`

### 1.3 แก้ GM แท็บหลุด/รีเฟรชบน iOS หรือ Android แล้วโดนถามชื่อ Player และชื่อ `'GM'` ถูกเขียนทับ (ข้อ 3) `[iOS Safari / Android Chrome]`
- **สาเหตุ:** หลังแท็บถูก OS ปิดคืน RAM (`inMemoryPersistence`) GM ได้ UID ใหม่ แต่โหนด GM เดิมยังอยู่ใน `members` ทำให้ `hasActiveGM` เป็น `true` และ `LobbyController` (`L183-L239`) เช็กคืน session เฉพาะ `role === 'player'` จึงเปิดหน้ากรอกชื่อ Player ให้ GM แล้วเอาชื่อนั้นไปเขียนทับใน `RoomSetupService`
- **ไฟล์ที่แก้ไข:**
  - `js/controllers/LobbyController.js` (`joinOrCreateRoom`):
    - เพิ่มการตรวจ `isReturningGM` จาก `existingMemberByToken?.role === 'game_master'`, `savedMember?.role === 'game_master'`, หรือ `members[user.uid]?.role === 'game_master'`
    - เมื่อเป็น `isReturningGM`: ตั้ง `role = 'game_master'`, `displayName = 'GM'`, ดึง `restoredBackupProfile` เดิมกลับมา, ข้าม `promptPlayerNameSelection()`, และส่งต่อให้ `roomSetupService.setupOrJoinRoom()` คืนสิทธิ์ GM ตามเดิมอย่างปลอดภัย

### 1.4 ป้องกัน Double-Tap / Race Condition บนเน็ตช้า และ Null Portfolio Crash (ข้อ 4 & ข้อ 14) `[iOS / Android — Slow Network]`
- **สาเหตุ:**
  - ปุ่มส่งออเดอร์ซื้อ/ขายหุ้นและตราสารหนี้ไม่ถูกล็อกขณะรอ `verifyPlayerExistsOnServer` / `updateRoom` ทำให้กดเบิ้ลแล้วเงินไม่พอตรวจไม่ทัน
  - `OrderSubmissionHandler.js` (`L47-L48`) อ่าน `this.state.portfolio.cash` และ `{ ...this.state.portfolio.stocks }` ตรงๆ เสี่ยง `TypeError` หาก `portfolio` ยังเป็น `null`
  - `GMManagementHandler.js` ไม่มี lock แยกตาม action เมื่อแตะรัว (โดยเฉพาะ `deductPlayerExpense` ที่ไม่มี confirm modal) ทำให้จ่าย/หักซ้ำได้
  - `PriceControlHandler.js` คำนวณ `updatedStocks` จาก local state *ก่อน* `await` ดึง snapshot ทำให้กด ▲/▼ รัวๆ แล้วทับราคาเดิมและทำ Undo Stack เพี้ยน
- **ไฟล์ที่แก้ไข:**
  - `js/controllers/trade/OrderSubmissionHandler.js`:
    - แก้ `L47-L48` ให้ปลอดภัยต่อ `null`: `const currentCash = this.state.portfolio?.cash ?? 0;` และ `const currentStocks = { ...(this.state.portfolio?.stocks || {}) };`
    - เพิ่ม `_isSubmittingStockOrder` flag และ disable `#submitOrderBtn` ใน `try/finally`
    - เพิ่ม `_inFlightDebtKeys = new Set()` เพื่อกันการแตะ `.debt-invest-btn` / `.debt-redeem-btn` ซ้ำขณะคำสั่งของตราสารตัวเดิมกำลังส่งอยู่
  - `js/controllers/trade/GMManagementHandler.js`:
    - เพิ่ม `_inFlightActions = new Set()` แยกตามคีย์ (`approve:${orderId}`, `reject:${orderId}`, `salary:${playerUid}`, `expense:${playerUid}`, `dividend:${playerUid}`, `bulkDividend`, `debtInterest:${playerUid}`) ครอบด้วย `try/finally` ป้องกันการแตะซ้ำขณะรอ confirm หรือ transaction
  - `js/controllers/board/PriceControlHandler.js`:
    - เพิ่ม lock/queue (`_isPriceBusy`) และย้ายการคำนวณ `updatedStocks` (สำหรับทั้งปรับราคาเดี่ยวและ Batch `+1 All` / `-1 All`) ไปอ่านจาก snapshot ล่าสุดหลัง `await Promise.all([getBoardSnapshot, getRoomStateSnapshot])` รวมถึงป้องกันการกด Undo/Redo ซ้อนกัน

### 1.5 อุดช่องโหว่สิทธิ์เขียนใน `database.rules.json` และแก้ `.validate` ที่ขัดกับระบบโอน GM (ข้อ 7) `[All Devices — Security]`
- **สาเหตุ:**
  - บรรทัด 13 ให้ `.write` ที่ระดับ `gameRooms/$roomCode` แก่ผู้เล่นทุกคนที่มีโหนด `members/$uid` หรือเขียน `gmTransferRequest/claimedBy` ทำให้กฏย่อยบรรทัด 16–77 ถูก bypass
  - บรรทัด 17 `.validate` เช็ก `data.parent().parent().child('gmTransferRequest/claimedBy').val() === $uid` (อ่านค่าเก่า `data` แทน `newData`) ทำให้การรับ GM ผ่าน transaction ในกฎจริงจะติด `PERMISSION_DENIED`
- **ไฟล์ที่แก้ไข:**
  - `database.rules.json`:
    - ปรับ rule ระดับ `gameRooms/$roomCode` (L13) ให้เหลือเฉพาะกรณีสร้างห้องใหม่ (`!data.exists()`), GM ของห้อง, หรือการลบห้องหมดอายุ/ไม่มีสมาชิก/ถูก reset โดยใช้เวลา server (`now > data.child('expiresAt').val()`)
    - กระจายสิทธิ์ `.write` ลงไปยัง child paths ที่ผู้เล่นต้องใช้จริง (เช่น `members/$uid`, `pendingOrders/$orderId`, `savedMembers/$sessionToken`, `gmTransferRequest`, `lastJoinedAt`, `lastActiveAt`) แทนการเปิด `.write` ระดับรากของห้อง
    - แก้ `.validate` ของ `members/$uid` (L17) ให้เช็ก `newData.parent().parent().child('gmTransferRequest/claimedBy').val() === $uid` และรองรับการโอน/รับ GM เมื่อ GM เดิมออฟไลน์เกิน grace period หรือเมื่อไม่มี GM เหลืออยู่

---

## Phase 2: Touch UX และ Layout มือถือ Android / iOS / In-App Browser (ข้อ 5, 6, 10, 11, 15)

### 2.1 แยก Hit Area ปุ่มปรับราคา ▲ / ▼ ไม่ให้ซ้อนทับกันบนมือถือ (ข้อ 5) `[iOS / Android Touch]`
- **สาเหตุ:** ปุ่ม `.control-btn` สูง `26–28px` ห่างกัน `4px` แต่ `::after` ขยาย `min-height: 44px` รอบจุดกึ่งกลาง ทำให้ปุ่ม ▼ ทับเข้ามาในครึ่งล่างของปุ่ม ▲
- **ไฟล์ที่แก้ไข:**
  - `css/market.css` (`L614-L644`, `L863-L920`): แยก rule เป็น `.control-btn.up::after` (ชิดล่าง ยืดขยายขึ้นด้านบน) และ `.control-btn.down::after` (ชิดบน ยืดขยายลงด้านล่าง) พร้อมปรับ `gap` ของคอนเทนเนอร์ปุ่มบนมือถือให้กดได้แม่นยำและคง Hit Area ไม่ต่ำกว่า `44px`

### 2.2 ดันปุ่มสลับภาษาและแถบบนหน้าเกมให้พ้น In-App Browser Banner (ข้อ 6) `[iOS / Android In-App Browser]`
- **สาเหตุ:** `.iab-guide-banner` เป็น `position: fixed; top: 0; z-index: 99999` บัง `.lobby-lang-toggle-wrap` (ที่วางแบบ `position: absolute`) และบังแถบบนของ `.page-shell` ในหน้าเกม (`#roomCountdownBadge`, `#dashboardLangToggleBtn`, `#roomQrBtn`, `#leaveRoomBtn`)
- **ไฟล์ที่แก้ไข:**
  - `css/in-app-browser.css` / `css/ios-compat.css`:
    - เพิ่มกฎ `body.has-iab-banner .lobby-lang-toggle-wrap` ให้ขยับ `top` ลงพ้นความสูงแบนเนอร์ + `env(safe-area-inset-top, 0px)`
    - เพิ่มกฎ `body.has-iab-banner .page-shell` (ทั้ง desktop และ `@media (max-width: 640px)`) ให้เพิ่ม `padding-top` พ้นความสูงแบนเนอร์ + `env(safe-area-inset-top, 0px)`

### 2.3 แก้ Layout จอเตี้ย / คีย์บอร์ดหน้า Lobby และ Android IME Composition (ข้อ 10) `[Android Chrome / Samsung / iPhone SE]`
- **สาเหตุ:**
  - เมื่อคีย์บอร์ด Android เปิด (`max-height: 650px`) โลโก้+ตัวละครถูกย่อลง แต่ `--lobby-code-box-y: -115px` และ `#lobbyScreen.lobby-keyboard-active main` (`translateY(-55px)`) ยังคงเดิม ทำให้กล่องรหัสพุ่งทับโลโก้และโดนตัดขอบบน
  - Android IME (Gboard / Samsung Keyboard) ระหว่าง composing หากเขียนทับ `value` + `setSelectionRange` อาจทำให้ตัวอักษรเบิ้ลหรือเคอร์เซอร์เพี้ยน
- **ไฟล์ที่แก้ไข:**
  - `css/lobby.css` (`L385-L426`): ปรับค่า `--lobby-code-box-y` และ `--lobby-joy-btn-y` ใน `@media (max-height: 650px) and (max-width: 640px)` และปรับระยะ `translateY` ของ `#lobbyScreen.lobby-keyboard-active main` / `:has(#lobbyForm:focus-within)` ไม่ให้ดันทับโลโก้หรือหลุดขอบ `overflow: hidden`
  - `js/controllers/lobby/LobbyInputHandler.js` (`L22-L36`): เพิ่ม helper สำหรับ sanitize input โดยเช็ก `if (e.isComposing) return;` ใน event `input` และเพิ่ม event `compositionend` ให้ทำความสะอาดค่า + อัปเดตสล็อตทันทีหลังจบ composition

### 2.4 ปรับ Intent URL และปุ่มสำรองสำหรับ Android Non-Chrome In-App Browser (ข้อ 11) `[Android In-App Browser]`
- **สาเหตุ:** `InAppBrowserService.js` ล็อกตายตัว `scheme=https;package=com.android.chrome` และไม่มีปุ่มคัดลอกลิงก์บน Android ทำให้เครื่องที่ไม่ใช้ Chrome (เช่น Samsung Internet / Xiaomi / Huawei) เปิดไม่ได้
- **ไฟล์ที่แก้ไข:**
  - `js/services/InAppBrowserService.js` (`L91-L109`, `L140-L190`):
    - สร้าง Android Intent URL โดยใช้ protocol จริง (`window.location.protocol.replace(':', '') || 'https'`), เพิ่ม `S.browser_fallback_url=${encodeURIComponent(currentUrl)}` และพิจารณานำ `package=com.android.chrome` ออกหรือใช้ fallback URL เพื่อเปิดเบราว์เซอร์หลักที่มีในเครื่องได้
    - เพิ่มปุ่มคัดลอกลิงก์ (`#iabCopyLinkBtn`) เป็นทางเลือกสำรองในแบนเนอร์ Android ด้วย และเชื่อมการอัปเดตข้อความเมื่อเปลี่ยนภาษาผ่าน `i18n.onChange`

### 2.5 แยก `.pill[data-value="ALL"].active` ออกนอก `@media (hover: hover)` (ข้อ 15) `[iOS / Android Touch]`
- **สาเหตุ:** `.pill[data-value="ALL"].active` ถูกครอบใน `@media (hover: hover)` (และมี `@media (hover: hover)` ซ้อน 2 ชั้นในหลายจุดของ `css/market.css`) ทำให้จอสัมผัสมองไม่เห็นสถานะ Active ของปุ่ม `ALL`
- **ไฟล์ที่แก้ไข:**
  - `css/market.css`: ย้าย `.pill[data-value="ALL"].active` ออกมาอยู่นอก `@media (hover: hover)` และเก็บกวาด `@media (hover: hover)` ที่ซ้อนกันซ้ำซ้อนโดยไม่เปลี่ยนพฤติกรรมของ desktop hover

---

## Phase 3: Audio iOS, Navigation, Session Migration และ Error Handling (ข้อ 8, 9, 12, 13)

### 3.1 แก้ `SoundService` ให้ปลดล็อกเร็วและรองรับสถานะ `interrupted` บน iOS (ข้อ 8) `[iOS Safari / Mobile]`
- **สาเหตุ:** โหลดหน้าเว็บสร้าง `<audio preload="auto">` 18 ตัวทันที, `_unlockAudio()` วน `await audio.play()` ครบทั้ง 18 ตัวแม้ `webAudioUnlocked === true`, และไม่รองรับ `ctx.state === 'interrupted'` หลังรับสายหรือสลับแอปบน iOS
- **ไฟล์ที่แก้ไข:**
  - `js/services/SoundService.js`:
    - เปลี่ยนการสร้าง HTML5 Audio pool เป็นแบบ lazy-init (สร้างเมื่อไม่มี Web Audio หรือจำเป็นต้องใช้ `_playWithPool` เท่านั้น)
    - ใน `_unlockAudio()`: หาก `webAudioUnlocked === true` ให้ตั้ง `this.unlocked = true` และถอน unlock listeners ทันทีโดยไม่ต้องรอวน `await audio.play()` 18 ตัว
    - เช็ก `ctx.state === 'suspended' || ctx.state === 'interrupted'` ทั้งใน `_unlockAudio()` และ `playSound()` พร้อม bind `ctx.addEventListener('statechange', ...)` เพื่อ re-arm unlock เมื่อถูกระบบ iOS interrupt

### 3.2 แก้ปุ่ม Back Android / Swipe-Back iOS ให้ยืนยันออกจากห้องครั้งเดียว (ข้อ 9) `[Android / iOS]`
- **สาเหตุ:** `popstate` ใน `AppLifecycleService.js` เปิด Confirm รอบที่ 1 แล้วไปเรียก `leaveBtn.click()` ซึ่งเปิด Confirm รอบที่ 2 ใน `RoomGovernanceController.js`
- **ไฟล์ที่แก้ไข:**
  - `js/controllers/room/RoomGovernanceController.js`: แยกเมธอด `executeLeaveRoom()` ออกจาก `bindLeaveRoomButton()` เพื่อทำงานออกจากห้องจริงโดยไม่ถามยืนยันซ้ำ
  - `js/MarketController.js` & `js/services/AppLifecycleService.js`: ส่ง callback `onLeaveRoom: () => this.roomGovernanceController.executeLeaveRoom()` เข้า `AppLifecycleService` และให้ `popstate` เรียก `this.onLeaveRoom()` โดยตรงหลังผู้เล่นยืนยันรอบแรกแล้ว (fallback เป็น `leaveBtn.click()` หากไม่ได้ส่ง callback)

### 3.3 แก้ Reset Prices สร้าง Portfolio ให้ GM และเพิ่ม Migration `lastExpenseDeducted` + `uid` (ข้อ 12) `[All Devices]`
- **สาเหตุ:** `DangerZoneHandler.js` ให้ `{ cash: 20000 }` แก่ GM ด้วยและลืมล้าง `lastExpenseDeducted: null` ขณะที่ `RoomRepository.joinRoomWithTransaction` ลืมย้าย `lastExpenseDeducted` และไม่อัปเดต `savedMembers[token].uid` เมื่อผู้ใช้กลับมาด้วย UID ใหม่
- **ไฟล์ที่แก้ไข:**
  - `js/controllers/board/DangerZoneHandler.js` (`L100-L122`): ข้ามการเขียน `portfolio` สำหรับ `member.role === 'game_master'` (คงข้อมูลสมาชิก GM เดิมไว้) และเพิ่ม `lastExpenseDeducted: null` ใน `updateRoom`
  - `js/repositories/RoomRepository.js` (`L307-L325`): เพิ่ม `'lastExpenseDeducted'` ใน array notification map ที่ migrate จาก `existingUidWithToken` ไป `userObj.uid` และอัปเดต `currentData.savedMembers[userObj.sessionToken].uid = userObj.uid`

### 3.4 แก้ Error Handling กรณี `SERVER_FULL` และจัดการ `maxPlayers` (ข้อ 13) `[All Devices]`
- **สาเหตุ:** `LobbyController.js` (`L137-L159`) ไม่ได้ตรวจ `sessionInfo.reason === 'SERVER_FULL'` จึงแสดง Modal "รหัสห้องไม่ถูกต้อง" แทนข้อความเซิร์ฟเวอร์เต็ม
- **ไฟล์ที่แก้ไข:**
  - `js/controllers/LobbyController.js`: เพิ่มเงื่อนไข `else if (sessionInfo.reason === 'SERVER_FULL')` ให้เรียก `this.renderer.showErrorAlert(t('common.notice'), sessionInfo.message || t('alert.serverFullMsg'))`
  - **การจัดการ `maxPlayers` / `#roomFullModal` (รอดำเนินการตาม Open Decision #1):**
    - หากเลือก **ทางเลือก A**: เพิ่มการตรวจจำนวนผู้เล่นใน `LobbySessionCoordinator.js` และ `RoomRepository.joinRoomWithTransaction` (ยกเว้น returning player/GM) แล้วแสดง `this.renderer.showRoomFullModal()`
    - หากเลือก **ทางเลือก B**: ลบ `#roomFullModal` และ reference ที่ไม่ได้ใช้

---

## Phase 4: UX มือถือจอแคบ, Performance, Tests และ Release Hygiene (ข้อ 16, 17, 18)

### 4.1 แก้ข้อความ `"CHECKING"` ที่ hardcode และเปลี่ยนแอนิเมชันสั่นเป็น GPU-only (ข้อ 16) `[Android / iOS]`
- **ไฟล์ที่แก้ไข:**
  - `js/renderers/LobbyViewRenderer.js`: นำเข้า `t` จาก `../services/I18nService.js`, แก้ `setLobbyChecking(false)` (`L123`) ให้ตั้ง `textSpan.textContent = t('lobby.checking')` และแก้ `triggerShakeCodeBox()` (`L156-L171`) ให้เปลี่ยนจาก `left` เป็น `transform: translate3d(...) translateY(${currentY})` พร้อมตรวจ `if (typeof codeBox.animate === 'function')`

### 4.2 ปรับ Toast บนมือถือจอแคบไม่ให้ตัดข้อความกลางประโยค (ข้อ 17) `[iOS / Android Small Screen]`
- **ไฟล์ที่แก้ไข:**
  - `js/services/ToastNotificationService.js` (`L53`, `L77`): ปรับ `border-radius: 20px` (แทน `9999px` ที่บีบเมื่อขึ้นหลายบรรทัด) และปรับ `<span>` ข้อความจาก `white-space: nowrap` เป็นการตัดคำสูงสุด 2 บรรทัด (`white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.35;`)

### 4.3 ลดภาระ Garbage Collection ตอนเปิดแอปบนเน็ตมือถือ (ข้อ 18) `[iOS / Android — Slow Network]`
- **สาเหตุ:** `MarketController.js` (`L194`) เรียก `garbageCollectExpiredRooms()` บนเครื่องผู้เล่นทุกคนทุกครั้งที่โหลดหน้า Lobby ซึ่งยิงอ่าน RTDB ทุกห้องพร้อมกัน
- **ไฟล์ที่แก้ไข:**
  - `js/MarketController.js` (`L194`): นำ `garbageCollectExpiredRooms()` ออกจาก `init()` ของผู้ใช้ทุกคน
  - `js/controllers/lobby/RoomSetupService.js`: เรียก `this.firebaseService.garbageCollectExpiredRooms().catch(...)` แบบ fire-and-forget เฉพาะฝั่งผู้สร้างห้องใหม่ / GM (ซึ่งเชื่อมโยงกับ `getServerNow()` ในข้อ 1 ด้วย)

### 4.4 การทดสอบ อัปเดตเวอร์ชันแคช และ CODEMAP (Release Hygiene)
- **Unit Tests (`tests/`):**
  - เพิ่ม/อัปเดต test ใน `tests/roomSyncModules.test.mjs`, `tests/governanceServices.test.mjs`, `tests/tradeService.test.mjs` และ/หรือเพิ่มไฟล์ test เฉพาะ (เช่น `tests/edgeCasesAndMobile.test.mjs`) เพื่อตรวจ:
    - `RoomRepository.getServerNow()`, `RoomCountdownController` ใช้เวลา server และไม่ลบห้องหาก `role !== 'game_master'` เมื่อเวลา server ยังไม่หมด
    - `LobbyDialogCoordinator` กด Cancel ไม่ลบห้อง
    - `LobbyController` คืนสิทธิ์ returning GM โดยไม่ถามชื่อ Player และแสดง alert `SERVER_FULL`
    - `OrderSubmissionHandler`, `GMManagementHandler`, `PriceControlHandler` ป้องกัน double submit และรองรับ `portfolio === null`
    - `DangerZoneHandler` Reset Prices ข้าม `portfolio` ของ GM และ `RoomRepository` migrate `lastExpenseDeducted` + `savedMembers.uid`
    - `SoundService` ข้าม HTML5 loop เมื่อ Web Audio ปลดล็อกแล้ว และรองรับ `interrupted`
    - `LobbyViewRenderer` `setLobbyChecking(false)` คงคำแปลภาษาปัจจุบัน
- **Verification Commands (รันหลังแก้ไขเสร็จทุก Phase):**
  - `node --check <file>` สำหรับทุกไฟล์ `.js` ที่แก้ไข
  - `node --test tests/*.test.mjs` รันชุดทดสอบ Unit Tests ทั้งหมด
- **Cache-Busting & Documentation:**
  - อัปเดต `"version"` เป็น `YYYYMMDD_NN` ถัดไปใน `version.json`, `index.html` (`meta[name="app-version"]`, `css/styles.css?v=...`, `js/app.js?v=...`), และ `css/styles.css` (`@import 'main.css?v=...'`)
  - อัปเดต `.agents/CODEMAP.md` เฉพาะบรรทัดที่เปลี่ยน (เช่น ขนาดไฟล์, เมธอดใหม่ของ `FirebaseService`/`RoomRepository`/`RoomGovernanceController`)
- **การตรวจหน้าจอมือถือจริง (Visual Feedback Loop):**
  - หากผู้ใช้ต้องการให้จำลองเปิดผ่าน Headless Browser บน viewport มือถือ Android/iOS และแคปภาพตรวจสอบ UI **จะขออนุญาตจากผู้ใช้ก่อนเริ่มรันเสมอ** ตามกฎ `.agents/AGENTS.md`
