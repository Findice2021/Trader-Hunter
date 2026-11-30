# แผนแก้ UI Lobby (มือถือ) และข้อความ "กำลังตรวจสอบ"

## ปัญหา
1. ข้อความ "กำลังตรวจสอบ..." จัดเรียงไม่สวย (letter-spacing ทำให้สระ/วรรณยุกต์ไทยแยก, ตัดบรรทัด, จุดไม่ตรงแนว)
2. มือถือ: ตัวอักษรรหัสล้นช่อง slot, คำว่า JOIN ไม่อยู่ในปุ่มแดง

## สาเหตุ
- `css/lobby-checking.css`: `letter-spacing: 0.08em`, indicator กว้างเท่าปุ่มจึงตัดบรรทัด
- `css/lobby.css`: selector `.lobby-joy-box` ไม่ตรงกับ class `lobby-join-box` ใน HTML; ฟอนต์ JOIN/slot ใช้ rem ไม่สัมพันธ์กับขนาดภาพ

## ไฟล์ที่แก้
`css/lobby-checking.css`, `css/lobby.css`, `css/code-slots.css`, cache-bust (`index.html`, `css/styles.css`, `version.json`)

## วิธีตรวจ
แคปภาพ headless Edge จำลองมือถือหลายขนาด (390x844, 360x740, 375x667, 390x600, root font 125%) + `node --test tests/*.test.mjs`
