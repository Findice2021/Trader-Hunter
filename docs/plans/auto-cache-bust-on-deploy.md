# แผนการล้างแคชเก่าอัตโนมัติเมื่อ Deploy (`VersionUpdateService`)

## วัตถุประสงค์
ให้เบราว์เซอร์ของผู้ใช้ตรวจสอบเวอร์ชันล่าสุดจาก `version.json` อัตโนมัติเมื่อเปิดแอปหรือกลับมาหน้าล็อบบี้ และล้างแคชเก่าทันทีเมื่อมีการ deploy เวอร์ชันใหม่ โดยไม่ลบข้อมูลตัวตนหรือ session การเล่นของผู้ใช้

## ขั้นตอนการทำงานของระบบ
1. โหลด `version.json?t=<timestamp>` ด้วย `{ cache: 'no-store' }` ภายใต้ timeout `NETWORK_TIMEOUTS.VERSION_CHECK_MS` (fail-open หากออฟไลน์หรือโหลดไม่สำเร็จ)
2. เปรียบเทียบ `serverVersion` กับ:
   - `meta[name="app-version"]` ใน `index.html` (จับกรณี `index.html` ถูกแคชค้าง)
   - `localStorage['th_app_version']` (จับกรณีอัปเกรดจากเวอร์ชันก่อนหน้า หรือผู้ใช้เดิมที่ไม่มี `th_app_version` แต่มีข้อมูลเก่า `traderHunter_playerName` / `th_last_active_room`)
3. หากต้องอัปเดตและยังไม่ติด reload guard (`sessionStorage['th_cache_bust_version']`):
   - ล้าง `CacheStorage` (`caches.delete`) และถอน `ServiceWorker` registrations ทั้งหมด
   - ล้างแคชชั่วคราวใน `sessionStorage` (`traderHunter_roomCodes`, `traderHunter_roomCodes_time`, `scrolled_*`) — **คงไว้** ซึ่ง `localStorage` (`traderHunter_playerName`, `th_session_*`, `th_last_active_room`)
   - Revalidate ไฟล์ `.js`, `.css` (same-origin) และ document ปัจจุบันด้วย `{ cache: 'reload' }` ภายใต้ timeout `NETWORK_TIMEOUTS.CACHE_REFRESH_MS`
   - บันทึก `th_cache_bust_version` + `th_app_version` แล้วเรียก `window.location.reload()` (คง query params เช่น `?room=CODE`)
4. หลังเข้าล็อบบี้ ผูก `visibilitychange` ตรวจอัปเดตซ้ำทุก >= 30 วินาทีเฉพาะตอนยังไม่อยู่ในห้องเกม (`!state.roomCode`)

## วิธีอัปเดตเวอร์ชันทุกครั้งที่ Deploy
1. อัปเดต `"version"` ใน `version.json` (เช่น `"20261129_02"`)
2. อัปเดต `meta[name="app-version"]`, `?v=...` ใน `index.html` และ `css/styles.css` ให้ตรงกัน
