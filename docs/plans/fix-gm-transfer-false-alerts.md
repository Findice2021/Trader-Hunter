# แผนแก้ไขปัญหาหน้าต่างแจ้งเตือน "Become GM" เด้งซ้ำทั้งที่ยังมี GM ใช้งานอยู่

## สาเหตุหลักทั้ง 5 จุด
1. **Ghost GM (`RoomRepository.configureDisconnectCleanup`):** เดิมตั้ง `onDisconnect(userRef).remove()` และ `onDisconnect(gmTransferRef).set({ active: true })` ทันทีเมื่อ WebSocket หลุด ทำให้ GM หายจาก `members` แต่ client ฝั่ง GM ไม่โดนเตะ/ไม่ถูกกู้คืน และยังเล่นต่อได้ปกติ
2. **ปุ่ม Decline ไม่จำสถานะรอบการขอ (`GMTransferSyncHandler`):** กด Decline แล้วซ่อน modal ชั่วคราว พอ `onValue` ที่รากของห้องยิงใหม่จากการอัปเดตใดๆ ก็เด้งซ้ำทันที
3. **GM จาก Danger Zone (`MarketBoardController.onBecomeGM` & `claimGMRoleWithTransaction`):** ไม่ได้ตั้ง `configureDisconnectCleanup(..., true)` ทำให้ติด `onDisconnect` แบบ Player (`online = false`) และ `claimGMRoleWithTransaction` ไม่เช็ก `online !== false` จนเกิด deadlock
4. **`onDisconnect` รั่วไหล (`RoomRepository` & `MarketController.unsubscribeAll`):** ไม่ได้ cancel `onDisconnect(gmTransferRef)` เมื่อเปลี่ยน role, ออกจากห้อง หรือถูกปิดแท็บ
5. **Write Storm (`GovernanceRepository.triggerGMTransfer`):** ใช้ `update()` ธรรมดาทำให้เครื่องผู้เล่นทุกเครื่องยิงเขียนซ้ำพร้อมกัน

## รายการแก้ไข
- [x] เพิ่ม `GM_DISCONNECT_GRACE_MS: 15000` ใน `js/config/gameConfig.js`
- [x] เพิ่ม `GMHandoverService.demoteGmInRoomData` ใน `js/services/GMHandoverService.js`
- [x] เปลี่ยน GM disconnect เป็น soft presence (`online: false` + `disconnectedAt`) พร้อม `.info/connected` auto-recovery และ `cancelDisconnectCleanup` ใน `js/repositories/RoomRepository.js`
- [x] ปรับ `triggerGMTransfer`, เพิ่ม `clearGMTransferRequest`, แก้ `claimGMRoleWithTransaction` และ `forceClaimGMRole` ใน `js/repositories/GovernanceRepository.js` และเพิ่ม delegates ใน `js/FirebaseService.js`
- [x] เพิ่ม Grace Period + จำ Decline ตาม `timestamp` + เคลียร์ request ค้างใน `js/controllers/sync/GMTransferSyncHandler.js`
- [x] แก้ `onBecomeGM` ใน `js/controllers/MarketBoardController.js`, `unsubscribeAll` ใน `js/MarketController.js` และ GM wake-up recovery ใน `js/services/AppLifecycleService.js`
- [x] เพิ่ม Unit Tests ใน `tests/governanceServices.test.mjs` และ `tests/roomSyncModules.test.mjs` และตรวจสอบด้วย `node --check` + `node --test`
