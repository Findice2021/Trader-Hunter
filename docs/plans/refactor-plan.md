# แผนการตรวจสอบ God Objects และแผนการ Refactor โปรเจกต์ Trader Hunter

**วันที่:** 2026-11-24  
**ขอบเขตการตรวจสอบ:** โครงสร้าง JavaScript (`js/`), Stylesheets (`css/`), `index.html`, Firebase Rules (`database.rules.json`, `firestore.rules`)

---

## 1. ภาพรวมระบบและสมมติฐานโหลด (Context & Assumed Load)

- **ภาพรวม:** เว็บแอปบอร์ดเกมหุ้น realtime "Trader Hunter" (หน้าจอ `Findice Dashboard` ใน `index.html`) พัฒนาด้วย vanilla HTML/CSS และ JavaScript ES Modules โดยไม่ใช้ framework, bundler, TypeScript หรือ automated test framework ใช้ Firebase 10.12.2 (Auth แบบ anonymous, Firestore อ่าน master settings/room codes, Realtime Database สำหรับข้อมูลห้อง/กระดานแบบ realtime) และ CDN (`SweetAlert2`, `qrcode-generator`, `es-module-shims`)
- **โหลดที่ประเมิน (Assumed Load):** มีห้องเกมเปิดเล่นพร้อมกันหลายห้อง ห้องละ 1 Game Master (GM) และผู้เล่นสูงสุด 5 คนต่อห้อง (ค่าเริ่มต้นใน `RoomRepository.createRoom`) โดยมีเพดานการเชื่อมต่อเซิร์ฟเวอร์ที่กำหนดไว้ในโค้ดคือ `95` คนพร้อมกัน (`checkServerCapacity`)

---

## 2. ผลการตรวจสอบ God Objects (God Object Audit)

แม้โปรเจกต์จะผ่านการแยกโครงสร้างแบบ Facade + ตัวย่อยมาบางส่วนแล้ว แต่ยังพบคลาสและเมธอดที่รวมความรับผิดชอบหลายโดเมน (ละเมิด SRP) หรือมีขนาดใหญ่เกินสมควรดังนี้:

| ไฟล์ | บรรทัด | เมธอด | ระดับความเสี่ยง | สรุปปัญหาหลัก |
|---|---:|---:|---|---|
| `js/repositories/RoomRepository.js` | 786 | 40 | **วิกฤต (God Object)** | รวม 5 โดเมนในคลาสเดียว + มีเมธอดชื่อซ้ำ 3 ชุด (`L188–488`) ที่ทับ `_getRoomCodes()` cache ทิ้ง |
| `js/controllers/sync/RoomSyncHandler.js` | 560 | 6 | **วิกฤต (God Method)** | `activate()` ยาว 385 บรรทัด (`L55–440`) รวม eviction, countdown, GM takeover, role transition, portfolio UI, toasts |
| `js/MarketController.js` | 556 | 17 | **สูง (God Coordinator)** | ถือ 14 imports + ฝัง inline event binding ของ Finance Modal ยาว ~140 บรรทัด (`L175–316`) ล้วง state ข้าม 3 ชั้น |
| `js/MarketRenderer.js` | 534 | 60 | **สูง (Fat Facade + Mixed View)** | เก็บ DOM refs ~40 ตัว + getter proxy 48 บรรทัด (`L78–125`) + logic สลับแท็บซ้ำซ้อน + dead DOM refs |
| `js/MarketState.js` | 521 | 31 | **สูง (Mixed State + DOM)** | ผูกติด DOM Element (`originalCards` + `.getAttribute`/`.querySelector`) และมี UI helper `calculateBetaColor` (`L404–419`) |
| `js/controllers/trade/GMManagementHandler.js` | 475 | 9 | **ปานกลาง-สูง** | รวม 6 ภารกิจการเงินของ GM, โค้ดซ้ำ 4 เมธอด, และแก้เงินสดแบบ non-atomic (`get()` → `update()`) |
| `js/renderers/GovernanceModalsRenderer.js` | 443 | 11 | **ปานกลาง** | รวม 4 โมดอลอิสระ (`gmTransferModal`, `gmDirectTransferModal`, `transferProfileModal`, `kickPlayerModal`) ในคลาสเดียว |
| `js/controllers/room/RoomGovernanceController.js` | 418 | 7 | **ปานกลาง** | จัดการทั้ง Leave Room, GM handover, Kick player, แก้ชื่อผู้เล่น + validation ซ้ำกับ `LobbyDialogCoordinator` |
| `js/renderers/ManagementTablesRenderer.js` | 405 | 5 | **ปานกลาง** | เป็น Renderer แต่แอบเก็บ state (`selectedFinancePlayerUid`) และควบคุม DOM ของ Finance Modal ข้ามโมดูล |
| `js/controllers/lobby/LobbyDialogCoordinator.js` | 392 | 4 | **ปานกลาง** | รวม modal flow 4 หน้าจอในไฟล์เดียว และ validation ชื่อซ้ำกับ `RoomGovernanceController` |

### รายละเอียด God Objects ที่ต้องจัดการ

1. **`js/repositories/RoomRepository.js` (786 บรรทัด, 40 เมธอด)**
   - **หน้าที่ที่ปะปนกัน (5 โดเมน):**
     1. Room CRUD & Realtime Listener (`createRoom`, `updateRoom`, `listenToRoom`, `setRoomGameMode`, `getRoomStateSnapshot`)
     2. Member Lifecycle & Disconnect Cleanup (`setMemberOnlineStatus`, `configureDisconnectCleanup`, `removeMemberFromRoom`, `restoreRoomMembersSnapshot`)
     3. Atomic Join & Session Migration (`joinRoomWithTransaction` ยาว 125 บรรทัด, `resetRoomWithKickAll`, `verifyPlayerExistsOnServer`)
     4. Server-wide Capacity & Garbage Collection (`_getRoomCodes`, `checkServerCapacity`, `garbageCollectExpiredRooms`, `deleteRoomData`, `setRoomExpirationIndex`)
     5. User & IP Session Lock (`registerUserSession`, `listenToUserSession`, `registerIpSession`, `listenToIpSession`)
   - **ความเสียหายเชิงโครงสร้าง:** มีเมธอดชื่อซ้ำประกาศทับกันถึง 3 ชุด (`L188–488`) ทำให้เมธอดที่เขียนไว้ก่อนหน้า (~250 บรรทัด) เป็น dead code และชุดล่างสุดที่ทำงานจริงกลับทิ้ง `_getRoomCodes()` cache ไปยิง Firestore ตรงๆ

2. **`js/controllers/sync/RoomSyncHandler.js` (560 บรรทัด, 6 เมธอด)**
   - เมธอด `activate(code)` (`L55–440`) มีความยาวถึง **385 บรรทัด** ทำงานหลายเรื่องพร้อมกันใน callback เดียวของ `onValue`:
     - ตรวจสถานะ Reset / Kicked / Evicted (เขียนบล็อก reset+redirect กลับ Lobby ซ้ำถึง 4 จุด: `L64–83`, `L101–127`, `L130–150`, `L246–263`)
     - ตั้งตัวนับถอยหลังอายุห้อง 3 ชั่วโมง
     - ตรวจ GM หลุด + เรียก `triggerGMTransfer` + เปิด `showGMTransferModal`
     - ตรวจ live role transition (GM ↔ Player) และเปิดโมดอลตั้งชื่อ
     - อัปเดต Portfolio, Debt Instruments, Player Pending Orders และ Dropdown options
     - ตรวจจับและยิง Toast + Sound 5 ชนิด (Order, Salary, Dividend, Debt Interest, Expense)
     - ตรวจออเดอร์ใหม่ของ GM และรีเฟรชหน้า Management ทั้งหมด

3. **`js/MarketController.js` (556 บรรทัด, 14 imports)**
   - นอกจากเป็นตัวประสานงานหลัก (Boot, Sync, Eviction, Resync, Management refresh) ยังฝัง inline event listeners ของ **Finance Modal** ไว้ใน `init()` (`L175–316` ยาว ~140 บรรทัด) และเข้าไปแก้ไข state ภายในของ renderer โดยตรงถึง 3 ชั้น (`this.renderer.portfolioRenderer.managementTablesRenderer.selectedFinancePlayerUid = null`)

4. **`js/MarketRenderer.js` (534 บรรทัด, 60 เมธอด/getters)**
   - เก็บ DOM element references ไว้ ~40 ตัว และมี getter proxies ถึง 48 บรรทัด (`L78–125`)
   - Logic การสลับแท็บ (`Market` / `Portfolio` / `Management`) และกำหนดคลาส Tailwind ถูกเขียนซ้ำแยกกัน 2 ที่ใน `updateControlsVisibility()` (`L266–329`) และ `bindTabEvents()` (`L363–413`)
   - มีเมธอดจัดการ Lobby UI (`showLobby`, `setLobbyChecking`, `clearRoomCodeSlots`, `triggerShakeCodeBox`) ปะปนอยู่กับ Dashboard Renderer
   - เก็บ reference ไปยัง ID ที่ไม่มีอยู่ใน `index.html` แล้ว (`#stockChart`, `#spectatorToggleBtn`, `#payAllDividendBtn`)

5. **`js/MarketState.js` (521 บรรทัด, 31 เมธอด)**
   - Business State ผูกติดกับ DOM โดยตรงผ่าน `this.originalCards` (`L22`) และเมธอด `getStockBeta`, `getStockSize`, `getFilteredAndSortedCards` ที่เรียก `.getAttribute(...)` / `.querySelector(...)`
   - มี static UI helper `calculateBetaColor(beta)` (`L404–419`) ที่คืนค่าสี CSS `hsl(...)` ปะปนอยู่ในคลาสจัดการ State

---

## 3. ปัญหาด้านอื่นๆ ทั้งระบบ (จัดลำดับความสำคัญ)

### 🔴 Must Fix (Security, Bugs, Data Loss, Scale)

1. **Stored XSS ในหลาย Renderer และ Toast Service**
   - **ไฟล์:** `js/renderers/GovernanceModalsRenderer.js` (`L113`, `L209`, `L243`, `L347`), `js/renderers/ManagementTablesRenderer.js` (`L71`, `L131`, `L191`), `js/services/ToastNotificationService.js` (`L70–72`)
   - **ปัญหา:** มีการนำ `player.displayName` และ `order.username` (ที่ผู้ใช้กรอกเองได้ 1–20 ตัวอักษร) รวมถึงข้อความแจ้งเตือน ไปประกอบเข้ากับ template string แล้วกำหนดลง `.innerHTML` โดยไม่ escape อักขระ HTML (`<`, `>`, `"`, `'`, `&`) ทำให้ผู้เล่นสามารถใส่ payload เพื่อรันสคริปต์บนหน้าจอ GM หรือผู้เล่นคนอื่นได้
   - **แนวทางแก้ไข:** สร้างฟังก์ชัน `escapeHtml()` กลาง หรือเปลี่ยนไปกำหนดค่าผ่าน `.textContent` / DOM nodes แทน `innerHTML` เมื่อมีข้อมูลจากผู้ใช้

2. **Dead Code และ Cache ถูกทับใน `RoomRepository.js` (`L188–488`)**
   - **ปัญหา:** ใน `RoomRepository.js` มีเมธอด `deleteRoomData` (3 ชุด), `setRoomExpirationIndex` (3 ชุด), `garbageCollectExpiredRooms` (3 ชุด), `checkServerCapacity` (2 ชุด), และ `registerGlobalPresence` (2 ชุด) ใน JavaScript ชุดล่างสุดจะทับชุดบนทั้งหมด ทำให้ชุดบน (~250 บรรทัด) ไม่ถูกเรียกใช้งานเลย และที่สำคัญคือ `garbageCollectExpiredRooms` (`L441–476`) กับ `checkServerCapacity` (`L389–431`) ชุดที่ทำงานจริงไม่ได้ใช้ `_getRoomCodes()` cache (`sessionStorage` TTL 10 นาที) ที่เขียนไว้ใน `L235–256` ทำให้ยิง Firestore `getDocs` + RTDB `get` ทุกห้องทุกครั้งที่เปิดหน้าเว็บและเข้าห้อง รวมถึง `deleteRoomData` ชุดล่าง (`L478–488`) ไม่ได้ลบ node `roomExpirations`
   - **แนวทางแก้ไข:** ลบชุดเมธอดที่ซ้ำซ้อนออกทั้งหมด คงไว้ชุดเดียวที่ใช้งานจริงโดยใช้ `_getRoomCodes()` cache และลบ `roomExpirations` ให้ครบ

3. **Non-Atomic Cash Mutation (Race Condition) ใน `GMManagementHandler.js`**
   - **ไฟล์:** `js/controllers/trade/GMManagementHandler.js` (`payPlayerSalary`, `deductPlayerExpense`, `payPlayerDividend`, `payAllPlayersDividend`, `payPlayerDebtInterest`)
   - **ปัญหา:** เมธอดการเงินของ GM อ่านยอดเงินปัจจุบันผ่าน `getRoomStateSnapshot()` แล้วคำนวณใน JS ก่อนสั่ง `updateRoom()` (ต่างจาก `TradingRepository.approveOrderWithTransaction` ที่ใช้ `runTransaction`) หากผู้เล่นส่งคำสั่งหรือ GM กดอนุมัติออเดอร์/จ่ายเงินคาบเกี่ยวกัน อาจเกิด lost update ทำให้ยอดเงินสดผู้เล่นคลาดเคลื่อนหรือหายได้
   - **แนวทางแก้ไข:** ย้ายการปรับยอดเงินสดของ GM ทั้งหมดไปทำผ่าน `runTransaction()` ใน `TradingRepository` (หรือ `FinanceRepository`) เพื่อรับประกัน atomicity

4. **ช่องโหว่สิทธิ์และความไม่สอดคล้องใน `database.rules.json`**
   - **ไฟล์:** `database.rules.json` (`L13`, `L25–42`, และทั้งไฟล์)
   - **ปัญหา:**
     - `traderHunter/gameRooms/$roomCode/.write` (`L13`) อนุญาต `!newData.exists()` สำหรับทุกคนที่ `auth != null` ทำให้ผู้ใช้ anonymous ใดๆ สามารถสั่งลบห้องเกมของผู้อื่นได้
     - `savedMembers`, `gmTransferRequest`, `ipSessions` เปิด `.write` เพียง `auth != null` โดยไม่ตรวจสิทธิ์สมาชิกในห้องหรือสิทธิ์ GM
     - ขาดกฎเฉพาะสำหรับ node ที่โค้ดเขียนใช้งานจริง ได้แก่ `lastExpenseDeducted` (เขียนโดย `GMManagementHandler.deductPlayerExpense`), `kickedMembers` (เขียนโดย `PlayerKickService` / `RoomRepository`), และ `gmHandoverEvent` (เขียนโดย `GovernanceRepository`)
   - **แนวทางแก้ไข:** ทบทวนและอัปเดต `database.rules.json` ให้ปิดช่องโหว่ลบห้อง/เขียนข้ามห้อง และกำหนด rule ให้ครบทุก node ที่แอปใช้งานจริง

5. **Duplicate Eviction Flow & Unreachable Dead Branch ใน `RoomSyncHandler.js`**
   - **ไฟล์:** `js/controllers/sync/RoomSyncHandler.js` (`L64–83`, `L101–127`, `L130–150`, `L246–263`)
   - **ปัญหา:** บล็อกเคลียร์ modal + unsubscribe + clear session + reset state + กลับ lobby ถูกเขียนซ้ำถึง 4 แห่งใน `activate()` โดยบล็อกที่ 4 (`L246–263`) ถูกเงื่อนไขเดียวกันใน `L130–150` ดัก return ออกไปก่อนแล้ว จึงเป็น dead branch
   - **แนวทางแก้ไข:** รวมศูนย์ logic การดีดผู้เล่นออก/รีเซ็ตห้องไว้ในตัวจัดการเดียว (เช่น `RoomEvictionHandler` หรือใช้ร่วมกับ `MarketController.handleEviction`) และลบบล็อกซ้ำ

---

### 🟡 Should Fix (Tests, Architecture, Rules, Maintainability)

6. **ไม่มีชุด Automated Tests สำหรับตรรกะการเงินและธุรกรรม**
   - **ปัญหา:** ระบบคำนวณราคา (`MarketMathService`), มูลค่าพอร์ต/ปันผล/ตราสารหนี้ (`TradeService`), การจัดลำดับ/state (`MarketState`), และ transaction logic ยังไม่มี unit tests ตรวจสอบ regression
   - **แนวทางแก้ไข:** เพิ่ม test suite ด้วย Node.js built-in `node:test` (0 dependencies) ใน `tests/` เพื่อรันตรวจได้ทันทีโดยไม่ต้องติดตั้ง package

7. **ละเมิดกฎ API Configuration (`.agents/AGENTS.md` ข้อ 4) และ Magic Constants กระจาย**
   - **ปัญหา:**
     - ยังไม่มี `js/config/apiConfig.js` ตามที่กฎ `.agents/AGENTS.md` ข้อ 4 กำหนด (hardcode `https://api.ipify.org?format=json` ใน `SessionLockService.js` `L80`, Firebase config และ CDN URL `https://www.gstatic.com/firebasejs/10.12.2/...` กระจายใน `FirebaseService.js` และทุก Repository)
     - Magic constants กระจายหลายจุด เช่น เงินเริ่มต้น `20000` (อยู่ใน `MarketState.js`, `TradingRepository.js`, `RoomRepository.js`, `PlayerSessionService.js`, `GMHandoverService.js`, `PlayerKickService.js`, `ManagementTablesRenderer.js`, `OrderSubmissionHandler.js`), เงินเดือน `10000` (`GMManagementHandler.js`), อายุห้อง `3 * 60 * 60 * 1000`, เพดานเซิร์ฟเวอร์ `95`
   - **แนวทางแก้ไข:** สร้าง `js/config/apiConfig.js` และ `js/config/gameConfig.js` เป็น Single Source of Truth

8. **ปัญหา CSS Overload, เส้นขอบขาว (ละเมิดกฎข้อ 3) และการโหลดซ้ำ**
   - **ตัวเลขที่ตรวจพบ:**
     - `css/market.css` (1,036 บรรทัด, `!important` 192 ครั้ง) และ `css/portfolio.css` (1,016 บรรทัด, `!important` 368 ครั้ง) รวมทั้งโปรเจกต์มี `!important` สูงกว่า 1,280 จุด ทำให้แก้ style ยากและต้องทับกันเป็นทอดๆ
     - พบกฏ `border` สีขาว/เทาอ่อนใน `market.css` (9 จุด), `portfolio.css` (11 จุด), `modal.css` (7 จุด), `player-kick.css` (7 จุด), `gm-transfer.css` (3 จุด), `base.css` (1 จุด), `main.css` (1 จุด) ซึ่งขัดกับกฎ **Strict No White Borders** ใน `.agents/AGENTS.md`
     - `css/gm-transfer.css` ถูกโหลด 2 ครั้ง: จาก `<link>` ใน `index.html` (`L16`) และ `@import` ใน `css/main.css` (`L35`)
     - `css/flat-theme.css` (`L147–154`, `L180–189`, `L205–213`, `L228–235`, `L321–329`, `L358–366`, `L381–390`, `L403–411`) มี `@media (hover: hover)` ซ้อนกัน 2 ชั้นโดยไม่จำเป็น
   - **แนวทางแก้ไข:** ลบ `<link>` ซ้ำของ `gm-transfer.css` ใน `index.html`, ล้าง `@media (hover: hover)` ซ้อนใน `flat-theme.css` และทยอยเปลี่ยนขอบขาว/ลด `!important` ตามกฎ Frameless / Borderless (โดยคงดีไซน์การ์ดหุ้นเดิมไว้ตามนโยบายโปรเจกต์)

9. **Dead Code, Orphan Files และ Reference ค้าง**
   - `patch.js` (รากโปรเจกต์): สคริปต์ patch ชั่วคราวในอดีตที่ไม่ได้ใช้ในแอป
   - `MarketRenderer.js` (`L23`, `L37`, `L57`) และ `MarketController.js` (`L168`) / `MarketBoardController.js` (`L235`) / `RoomSyncHandler.js` (`L187`, `L278`, `L306`): อ้างถึง `#stockChart`, `#spectatorToggleBtn`, `#payAllDividendBtn` ซึ่งไม่มี Element เหล่านี้อยู่ใน `index.html` แล้ว
   - `withTimeout` ถูกเขียนซ้ำใน `LobbySessionCoordinator.js` และ `RoomSetupService.js` (และมี proxy ใน `LobbyController.js`)
   - `Assets/Sounds/Pay_money.mp3` มีไฟล์แต่ `SoundService` ไม่ได้ใช้งาน

10. **โครงสร้าง `index.html` ขนาดใหญ่ (~1,213 บรรทัด)**
    - การ์ดหุ้น 16 ใบถูก hardcode ซ้ำกันเป็นบล็อก HTML ยาว ~350 บรรทัด หากเพิ่ม/แก้ attribute ของการ์ดต้องแก้ซ้ำ 16 จุด (สามารถปรับให้สร้างจาก template/data ในภายหลังได้ แต่ต้องระวังความเข้ากันได้กับ `MarketState`)

---

### 🟢 Nice to Have

11. **`MarketController.checkAndAutoReconnect()` (`L352–364`)**: คืนค่า `false` เสมอและทำงานซ้ำซ้อนกับการ prefill ใน `LobbyInputHandler.prefillLastActiveRoomCode()`
12. **`RoomRepository.registerIpSession` / `listenToIpSession` (`L764–785`)**: ตรวจสอบว่ายังมี caller ใช้งานอยู่หรือไม่ หากไม่มีแล้วสามารถลบออกเพื่อลดขนาดไฟล์

---

## 4. แผนการ Refactor แบบเป็นเฟส (Zero Regression Roadmap)

ดำเนินการทีละเฟสโดยรักษาพฤติกรรมเดิม 100% และทดสอบหลังจบทุกเฟส:

### Phase 0: สร้าง Safety Net (Automated Tests)
- **เป้าหมาย:** มีชุดทดสอบอัตโนมัติป้องกัน regression ก่อนแตะต้องโครงสร้างโค้ด
- **งานที่ทำ:**
  - เพิ่มไฟล์ test ด้วย Node.js built-in `node:test` + `assert/strict` (ไม่เพิ่ม dependency):
    - `tests/marketMath.test.js` (ปัดราคาหลักร้อย, step up/down, beta exponential, reset)
    - `tests/tradeService.test.js` (ตรรกะ BUY/SELL, คำนวณปันผลตามขนาด S/M/L, ตราสารหนี้)
    - `tests/marketState.test.js` (filter/sort, portfolio stats, undo/redo history)
    - `tests/governanceServices.test.js` (`GMHandoverService`, `PlayerKickService`, `RoomInviteService`)
- **เกณฑ์ผ่าน:** `node --test tests/*.test.js` ผ่าน 100%

### Phase 1: แก้ไขความปลอดภัยและบั๊กวิกฤต (Security & Critical Fixes)
- **เป้าหมาย:** ปิดช่องโหว่ XSS, คืนการทำงาน Cache ใน `RoomRepository`, แก้ Race Condition การเงิน, และปิดช่องโหว่ Database Rules
- **งานที่ทำ:**
  1. สร้าง `js/utils/htmlUtils.js` (`escapeHtml`) แล้วนำไปครอบค่าผู้ใช้ทั้งหมดก่อนใส่ `innerHTML` (หรือเปลี่ยนเป็น `.textContent`) ใน `GovernanceModalsRenderer.js`, `ManagementTablesRenderer.js`, `ToastNotificationService.js`
  2. ลบเมธอดที่ประกาศทับซ้ำ 3 ชุดใน `RoomRepository.js` (`L188–488`) เหลือชุดเดียวที่ใช้ `_getRoomCodes()` cache และลบ `roomExpirations` ครบถ้วน
  3. เพิ่ม atomic transaction methods ใน `TradingRepository.js` (เช่น `adjustPlayerCashWithTransaction`, `payBulkDividendWithTransaction`) และให้ `GMManagementHandler.js` เรียกใช้แทน `get()` + `update()`
  4. ปรับปรุง `database.rules.json` (จำกัดสิทธิ์ลบห้อง, เพิ่ม rule ของ `lastExpenseDeducted`, `kickedMembers`, `gmHandoverEvent`, เข้มงวดสิทธิ์ `savedMembers` / `gmTransferRequest`)
- **เกณฑ์ผ่าน:** `node --check` + `node --test` ผ่านทั้งหมด และตรวจสอบผล diff ของ `database.rules.json`

### Phase 2: แตก God Objects ตามหลัก SRP (ทีละโมดูล)
- **Phase 2.1: แยก `js/repositories/RoomRepository.js` (786 → ~3 ไฟล์ย่อย)**
  - `RoomRepository.js`: Room CRUD, `joinRoomWithTransaction`, `resetRoomWithKickAll`, member online status, `configureDisconnectCleanup`
  - `RoomMaintenanceRepository.js`: `_getRoomCodes`, `checkServerCapacity`, `garbageCollectExpiredRooms`, `deleteRoomData`
  - `SessionRegistryRepository.js`: `registerUserSession`, `listenToUserSession`, `registerIpSession`, `listenToIpSession`, `saveMemberSnapshot`, `getMemberSnapshot`
  - คง delegate methods ใน `FirebaseService.js` เพื่อไม่ให้กระทบ callers เดิม
- **Phase 2.2: แยก `js/controllers/sync/RoomSyncHandler.js` (560 → ไฟล์ละ ~100–160 บรรทัด)**
  - `RoomSyncHandler.js`: Orchestrator รับ `listenToRoom` และกระจายงาน
  - `RoomEvictionHandler.js`: รวม logic Reset / Kicked / Not-in-members ที่ซ้ำ 4 จุด (และลบ dead branch `L246–263`)
  - `RoomCountdownController.js`: จัดการ `startRoomCountdownTimer` และการนับถอยหลังหมดอายุ
  - `GMTransferSyncHandler.js`: จัดการ `gmTransferRequest` และ Live Role Transition (GM ↔ Player)
  - `RoomNotificationDispatcher.js`: ตรวจจับ timestamp ของ Order / Salary / Dividend / Debt Interest / Expense / New GM Order แล้วยิง Toast + Sound
- **Phase 2.3: แยก Finance Modal Controller ออกจาก `js/MarketController.js`**
  - ย้าย logic ผูก event ของ Finance Modal (`L175–316`) ไปสร้างเป็น `js/controllers/trade/FinanceModalController.js`
  - เปลี่ยนจากการล้วงแก้ `renderer.portfolioRenderer.managementTablesRenderer.selectedFinancePlayerUid` มาจัดการ state `selectedPlayerUid` ภายใน `FinanceModalController` และส่ง callback ให้ `ManagementTablesRenderer`
- **Phase 2.4: ลดภาระ `js/MarketRenderer.js`**
  - แยกการสลับแท็บและการคุม UI visibility (`Market`/`Portfolio`/`Management`) ออกเป็น `js/renderers/NavigationTabRenderer.js` (ลบความซ้ำซ้อนระหว่าง `updateControlsVisibility` และ `bindTabEvents`)
  - ย้าย Lobby UI helpers (`showLobby`, `setLobbyChecking`, `clearRoomCodeSlots`, `triggerShakeCodeBox`) ไปที่ `js/renderers/LobbyViewRenderer.js`
  - ลบ dead DOM refs (`#stockChart`, `#spectatorToggleBtn`, `#payAllDividendBtn`)
- **Phase 2.5: แยก DOM ออกจาก `js/MarketState.js`**
  - ดึง metadata หุ้น (`symbol`, `sector`, `size`, `beta`, `initialPrice`) ออกมาเก็บเป็น plain objects ใน constructor แทนการ query DOM ใน `getStockBeta` / `getStockSize`
  - ย้าย `MarketState.calculateBetaColor` ไปไว้ที่ `CardGridRenderer` (คง re-export ชั่วคราวหากมี caller ใช้)
- **Phase 2.6: Clean up `GMManagementHandler.js` และ `GovernanceModalsRenderer.js`**
  - รวมแพตเทิร์นซ้ำใน `GMManagementHandler.js` (โหลด snapshot + ตรวจ player + confirm + capture undo + transaction + toast)
  - แยก `TransferProfileModalRenderer.js` ออกจาก `GovernanceModalsRenderer.js` และรวม validation ชื่อผู้เล่นเป็น helper เดียวใช้ร่วมกันระหว่าง `RoomGovernanceController` กับ `LobbyDialogCoordinator`

### Phase 3: รวมศูนย์ Configuration, ลบ Dead Code และ CSS Hygiene
- **งานที่ทำ:**
  1. สร้าง `js/config/apiConfig.js` (Firebase config, `ipify` endpoint, timeout constants) และ `js/config/gameConfig.js` (initial cash `20000`, default salary `10000`, room TTL `3 ชม.`, max players `5`, server capacity `95`, max undo `50`) แล้วแทนที่ magic values ในทุกไฟล์
  2. รวม `withTimeout` ไว้ใน `js/utils/asyncUtils.js` (ลบตัวซ้ำใน `LobbySessionCoordinator` และ `RoomSetupService`)
  3. ลบ `patch.js`, ลบ `<link>` ซ้ำของ `css/gm-transfer.css` ใน `index.html`, ลบ `@media (hover: hover)` ซ้อนใน `css/flat-theme.css`
  4. วางแผนรอบถัดไปเพื่อตรวจและแก้กฎ **Strict No White Borders** และลด `!important` ใน `css/market.css`, `css/portfolio.css`, `css/modal.css`, `css/player-kick.css`, `css/gm-transfer.css` (ต้องตรวจ visual กับผู้ใช้ก่อนแก้)

### Phase 4: Verification & CODEMAP Sync
- รัน `node --check` กับทุกไฟล์ `.js` ที่เพิ่ม/แก้ไข
- รัน `node --test tests/*.test.js` ให้ผ่านครบ 100%
- อัปเดต `.agents/CODEMAP.md` ให้ตรงกับโครงสร้างไฟล์ใหม่ทุกโมดูล (ตามกฎข้อ 6 ใน `.agents/AGENTS.md`)

---

## 5. สรุปประมาณการและข้อจำกัดการตรวจสอบ

- **ประมาณการโค้ดที่ลด/จัดระเบียบได้ (Lean Estimate):** ลด dead code และโค้ดซ้ำได้ประมาณ **400–550 บรรทัด** (หลักๆ มาจากเมธอดซ้ำใน `RoomRepository.js` ~250 บรรทัด, eviction ซ้ำใน `RoomSyncHandler.js` ~80 บรรทัด, proxy/dead refs ใน `MarketRenderer.js` ~70 บรรทัด, การสลับแท็บซ้ำซ้อน, และ `patch.js`) โดยไม่เพิ่ม external dependency ใดๆ
- **ส่วนที่ยังไม่ได้ตรวจลึก (Not Checked):**
  - การทำงานจริงของ Firebase rules ที่ deploy อยู่บน cloud (ใน `CODEMAP.md` มีหมายเหตุว่าอาจไม่ตรงกับ `database.rules.json` ใน repo)
  - ผลกระทบด้าน pixel-by-pixel ของ CSS หากมีการลบ `!important` หรือเปลี่ยน white borders ในอนาคต
  - การทดสอบ runtime แบบ end-to-end ผ่าน browser จริง (ยังไม่มี browser test suite)

---

## 6. สถานะการดำเนินการ (Execution Status)

| Phase | รายละเอียด | สถานะ |
|---|---|---|
| **Phase 0** | สร้าง Automated Safety Net Tests (`node:test`) | ✅ เสร็จสิ้น |
| **Phase 1** | แก้ Stored XSS, ลบ dead code + คืน cache `RoomRepository`, ทำ GM cash transactions เป็น atomic, ปรับ `database.rules.json` | ✅ เสร็จสิ้น |
| **Phase 2.1** | แยก `RoomRepository` → `RoomRepository` + `RoomMaintenanceRepository` + `SessionRegistryRepository` | ✅ เสร็จสิ้น |
| **Phase 2.2** | แยก `RoomSyncHandler` → `RoomEvictionHandler` + `RoomCountdownController` + `GMTransferSyncHandler` + `RoomNotificationDispatcher` | ✅ เสร็จสิ้น |
| **Phase 2.3** | แยก `FinanceModalController` ออกจาก `MarketController` และถอดการแก้ state ข้ามชั้นใน `ManagementTablesRenderer` | ✅ เสร็จสิ้น |
| **Phase 2.4** | แยก `NavigationTabRenderer` + `LobbyViewRenderer` ออกจาก `MarketRenderer` และลบ dead `#stockChart` ref | ✅ เสร็จสิ้น |
| **Phase 2.5** | แยก `stockMetadata` ออกจาก DOM ใน `MarketState` และลบ static `calculateBetaColor` | ✅ เสร็จสิ้น |
| **Phase 2.6** | รวม helper ใน `GMManagementHandler`, แยก `TransferProfileModalRenderer`, รวม `validatePlayerName` | ✅ เสร็จสิ้น |
| **Phase 3** | รวมศูนย์ `apiConfig.js`, `gameConfig.js`, `asyncUtils.js`, ลบ `<link>` ซ้ำ `gm-transfer.css`, แก้ `@media (hover: hover)` ซ้อนใน `flat-theme.css` | ✅ เสร็จสิ้น |
| **Phase 4** | อัปเดต `.agents/CODEMAP.md`, รัน `node --check` ทั้งโปรเจกต์ และรัน `node --test tests/*.test.mjs` | ✅ เสร็จสิ้น |

---

## 7. คำถามและรายการที่ค้างไว้สำหรับผู้ใช้งาน (Open Questions & Deferred Decisions)

รายการต่อไปนี้ถูกข้ามไว้ระหว่างการ Refactor เพราะต้องรอการตัดสินใจจากผู้ใช้งานหรือต้องตรวจสอบบนสภาพแวดล้อมจริง:

1. **การเปลี่ยนโปรเจกต์ Firebase ใหม่ผ่าน Firebase CLI:**
   - ขณะนี้ได้รวม `FIREBASE_CONFIG` มาไว้ที่จุดเดียวใน `js/config/apiConfig.js` แล้ว สามารถสลับโปรเจกต์ได้ทันทีเพียงเลือกโปรเจกต์เป้าหมายจาก 6 โปรเจกต์ที่มีใน Firebase CLI (`findiceproject`, `for-deploy-26583`, `trade-journal-d51d8`, `my-portfolio-fb4ea`, `ai-smart-goal`, `pregnancy-journal-162ba`)
2. **การ Deploy `database.rules.json` ขึ้น Firebase Cloud:**
   - ได้อุดช่องโหว่การลบห้อง/เขียนข้ามห้อง และเพิ่ม rule สำหรับ `lastExpenseDeducted`, `kickedMembers`, `gmHandoverEvent` ในไฟล์ `database.rules.json` แล้ว แต่ยังไม่ได้ deploy (ตามกฎ No Auto-Deploy) — ควรตรวจสอบเทียบกับ rules ที่ใช้งานอยู่จริงบน Firebase Console ก่อนสั่ง deploy
3. **ไฟล์และโค้ดที่อาจไม่ได้ใช้แล้ว (รอการยืนยันก่อนลบ):**
   - `patch.js` ที่รากโปรเจกต์ (สคริปต์ patch ชั่วคราวในอดีต)
   - `Assets/Sounds/Pay_money.mp3` (มีไฟล์เสียงแต่ `SoundService` ไม่ได้เรียกใช้)
   - Hooks ของปุ่มที่ไม่มีอยู่ใน `index.html` แล้ว ได้แก่ `#spectatorToggleBtn` (`MarketRenderer.js`, `MarketBoardController.js`, `GMTransferSyncHandler.js`) และ `#payAllDividendBtn` (`MarketRenderer.js`, `MarketController.js`) — ยังคงไว้ชั่วคราวเพื่อความปลอดภัย เผื่อมีการนำปุ่มกลับมาใช้ใน UI
4. **การแก้กฎ `Strict No White Borders` และลด `!important` ในไฟล์ CSS เดิม:**
   - `css/market.css`, `css/portfolio.css`, `css/modal.css`, `css/player-kick.css`, `css/gm-transfer.css` ยังมี `!important` และเส้นขอบสว่างค้างอยู่ — ข้ามไว้ก่อนเพื่อไม่ให้กระทบหน้าตา UI เดิมแบบไม่ตั้งใจ และควรทำควบคู่กับการตรวจ visual บนหน้าเว็บจริง
5. **`checkAndAutoReconnect()` ใน `MarketController.js` และการ์ดหุ้น 16 ใบใน `index.html`:**
   - ยังคงโครงสร้างเดิมไว้ (100% behavior preservation) หากต้องการลดขนาด `index.html` ในอนาคตสามารถสร้างการ์ดหุ้นจาก template/data ใน JS ได้

