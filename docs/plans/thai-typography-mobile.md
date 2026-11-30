# แผนปรับปรุงการแสดงผลภาษาไทยบนมือถือ (Thai Typography)

## ปัญหา
- `letter-spacing` ที่ใช้กับป้ายภาษาอังกฤษทำให้สระและวรรณยุกต์ภาษาไทยแยกออกจากพยัญชนะ
- `line-height` บางจุดแคบ ทำให้สระบน/ล่างชนกัน
- ฟอนต์หลักเป็น `Inter, system-ui, -apple-system, sans-serif` ซึ่งไม่มี fallback ฟอนต์ไทยเฉพาะ

## แนวทาง
- เพิ่มไฟล์ `css/thai-typography.css` โดยใช้ selector `html:lang(th)` เพื่อปรับเฉพาะโหมดภาษาไทย:
  - ใช้ฟอนต์ไทยของระบบเป็น fallback (iOS: Sukhumvit Set / Thonburi, Android: Noto Sans Thai, Windows: Leelawadee UI) โดยไม่โหลด web font เพิ่ม
  - ปิด `letter-spacing` (`normal !important`) ยกเว้นส่วนรหัส/ตัวเลข/โลโก้ที่ตั้งใจเว้นระยะ
  - ปรับ `line-height` สำหรับหัวข้อ (1.4) และเนื้อหา/รายการ/SweetAlert (1.6)
  - ตั้ง `word-break: normal`, `overflow-wrap: break-word`, `text-wrap: balance/pretty`

## ไฟล์ที่แก้
- `css/thai-typography.css` (ไฟล์ใหม่ + เพิ่มกฎ `white-space: nowrap` สำหรับแท็บ/ปุ่ม/ตาราง/การ์ดสรุปบนมือถือ)
- `css/main.css` (`@import 'thai-typography.css'`)
- `version.json`, `index.html`, `css/styles.css` (cache-bust `20261130_03`)
- `.agents/CODEMAP.md`

## วิธีตรวจ
- ตรวจสอบว่า `I18nService` ตั้ง `document.documentElement.lang = 'th'` ตอน boot
- รัน `node --test tests/*.test.mjs`
