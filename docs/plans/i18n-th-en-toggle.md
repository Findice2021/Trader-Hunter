# แผนการเพิ่มปุ่ม Toggle Switch เปลี่ยนภาษาไทย–อังกฤษ (TH / EN)

## วัตถุประสงค์
เพิ่มปุ่ม Toggle Switch สลับภาษาไทย (`th`) และอังกฤษ (`en`) ที่ซิงค์กันทั้งหน้า Lobby (มุมขวาบน) และแถบบนของหน้าเกม (ข้างปุ่ม QR / Leave Room) โดยเริ่มต้นเป็นภาษาไทยและจำค่าไว้ใน `localStorage['th_app_lang']` พร้อมแปลข้อความทั้งแอป (UI, โมดอล, ตาราง, Toast, Alert, Validation) โดยคงสัญลักษณ์หุ้น (`KTF`, `ABF` ฯลฯ), `FINDICE`, `GM`, `Beta` และ `S/M/L` ไว้ตามเดิม

## สถาปัตยกรรมและการเปลี่ยนแปลง
1. **Dictionary & Service:**
   - [js/config/translations.js](../../js/config/translations.js): รวมพจนานุกรม `TRANSLATIONS.th` และ `TRANSLATIONS.en` แบบคีย์ตรงกัน 100%
   - [js/services/I18nService.js](../../js/services/I18nService.js): จัดการภาษาปัจจุบัน, `t(key, params)`, `applyToDOM()`, `bindToggleButtons()`, `onChange()` และรองรับ Safari Private Mode (`try/catch`)
2. **UI & CSS:**
   - [css/lang-toggle.css](../../css/lang-toggle.css): สไตล์ Toggle Pill (60fps `transform`, 44px touch target, ไร้เส้นขอบขาวสว่าง, รองรับ iOS safe-area)
   - [index.html](../../index.html): วาง `#lobbyLangToggleBtn` และ `#dashboardLangToggleBtn` พร้อม attribute `data-i18n*` โดยไม่ทำลาย `id="..."` หรือ `<span>` ย่อยภายใน
3. **การเชื่อมต่อทั้งแอป & อัปเดตเวอร์ชัน:**
   - เชื่อม `t(...)` และ `i18n.onChange(...)` ใน `js/app.js`, `MarketController.js`, controllers, renderers, services และ `validationUtils.js`
   - อัปเดตเวอร์ชันเป็น `20261129_02` ใน `version.json`, `index.html` และ `css/styles.css`
4. **การทดสอบ:**
   - เพิ่ม [tests/i18nService.test.mjs](../../tests/i18nService.test.mjs) ตรวจความครบถ้วนของคีย์/placeholder ระหว่าง TH-EN, DOM binding, toggle sync, `validatePlayerName` และการทนทานเมื่อ `localStorage` error
