กฎเกณฑ์การสั่ง Build และการทดสอบระบบ (Build & Testing Rules)

**การลดความถี่การ Build สำหรับงานขนาดเล็ก (Minor Changes Pass) ⚡
- ข้อกำหนด: หากเป็นการแก้ไขเพียงเล็กน้อย (เช่น เปลี่ยนข้อความ แก้คำแปล หรือปรับ Layout โดยไม่มีการเพิ่ม Tailwind classes หรือ CSS rules ใหม่) ไม่จำเป็นต้องสั่ง npm run build ทุกครั้ง
- เป้าหมาย: เพื่อประหยัดเวลาและลดภาระประมวลผลที่ไม่จำเป็น

**การทดสอบอย่างเคร่งครัดเมื่อมีการเปลี่ยนแปลงใหญ่ (Major Changes & Refactoring Mandatory Testing) 🛠️
- ข้อกำหนด: เมื่อมีการแก้ไขโค้ดขนาดใหญ่ ทำ Clean Code หรือ Refactor โค้ด ต้องทำการรันคำสั่งทดสอบระบบทุกครั้งก่อนจบงาน ได้แก่:
- node --check เพื่อตรวจสอบไวยากรณ์สคริปต์ JavaScript
- npm run build เพื่อตรวจสอบระบบ Build และ CSS Utility Classes ใหม่

**ขั้นตอนการตรวจสอบผลลัพธ์การทำงาน (Execution & Result Verification Check) 🔍
- ตรวจสอบเทียบกับแผน (Plan Matching): ตรวจสอบว่าผลลัพธ์หลังแก้ไขตรงตามวัตถุประสงค์ที่วางไว้หรือไม่
- ตรวจสอบความสะอาดของระบบ (Build & Syntax Health): ยืนยันว่าไม่มีข้อผิดพลาด (Syntax Error/Build Error) ปรากฏใน Terminal
- ตรวจสอบภาพรวมงาน (Regression Check): ตรวจสอบว่าฟังก์ชันเดิมยังคงทำงานได้ปกติ และไม่มี Side Effect กระทบกับส่วนอื่นของระบบ
- การตรวจสอบผลลัพธ์แบบ Visual Feedback Loop (Visual Feedback Loop Verification) 🔄👁️:
  - **ข้อกำหนดการขออนุญาตก่อนเริ่มทำ (Must Ask Permission & Present Reasons First) ⚠️:** ห้ามทำการเปิด Headless Browser แคปภาพหน้าจอ หรือรันกระบวนการ Visual Feedback Loop เองโดยพลการเด็ดขาด หากพิจารณาแล้วเห็นว่ามีความจำเป็นต้องใช้ (เช่น เป็นงาน UI/UX ที่ซับซ้อนสูง มีความเสี่ยงต่อการแสดงผลเพี้ยน หรือต้องเทียบแบบ Pixel-by-Pixel) **ต้องหยุดถามผู้ใช้งานก่อนเสมอ พร้อมทั้งระบุเหตุผลและความจำเป็นอย่างชัดเจน** และจะทำได้ต่อเมื่อได้รับคำอนุมัติจากผู้ใช้งานแล้วเท่านั้น
  - ความหมาย: การสร้างลูปการทำงานที่ให้ AI สร้างผลลัพธ์ออกมาก่อน -> ส่งภาพผลลัพธ์นั้นกลับไปให้ Multimodal AI (AI ที่มองเห็นภาพได้) ตรวจสอบด้วยสายตา -> AI เปรียบเทียบภาพที่ได้กับ "แผน/ความต้องการเดิม" -> ส่งคำสั่งกลับไปแก้ไขจนกว่าจะตรงตามแผน
  - แนวทางปฏิบัติ (เฉพาะเมื่อผู้ใช้อนุญาตแล้วเท่านั้น):
    1. เมื่อได้รับอนุญาตแล้ว ให้สร้างภาพผลลัพธ์ (Capture Screenshot/Render) ออกมาจริง
    2. ใช้ความสามารถ Multimodal ในการเปิดดูและตรวจสอบภาพจริงเทียบกับภาพต้นแบบหรือข้อกำหนด
    3. หากพบจุดที่ไม่ตรงตามแผน (เช่น สัดส่วนผิดเพี้ยน, ช่องว่างเกิน, องค์ประกอบตกหล่น) ให้วนทำการแก้ไขและตรวจสอบภาพใหม่ซ้ำๆ จนกว่าจะสมบูรณ์ ก่อนส่งมอบงานให้ผู้ใช้

## 🎯 1. มาตรฐานการทำงานและการพัฒนา (Development Standards)
- **Best Practices & Clean Code:** เขียนโค้ดที่สะอาด มีระเบียบ รองรับการขยายระบบ (Scalability) และยึดมาตรฐานสากล (Production-Ready)
- **OOP & SOLID Principles:** เขียนโค้ดตามหลักการ OOP และ SOLID Principles อย่างเคร่งครัด และแยกตรรกะการคำนวณ (Business/Math Logic) ออกจากส่วนแสดงผล/ควบคุมเหตุการณ์ (View/Event Controllers)
- **Strict No God Object:** ห้ามสร้าง God Object หรือ God Class ที่รวมความรับผิดชอบ (Responsibilities) หรือตรรกะหลายอย่างไว้ในคลาส/ออบเจกต์เดียวโดยเด็ดขาด ต้องยึดหลัก Single Responsibility Principle (SRP) อย่างเคร่งครัด โดยแยกส่วนการคำนวณ (Business/Math Logic), การจัดการสถานะ (State Management), และส่วนแสดงผล/ควบคุมเหตุการณ์ (View/Event Controllers) ออกเป็นคลาสหรือโมดูลย่อยที่ชัดเจนและมีหน้าที่เฉพาะเจาะจง
- **Security First:** ป้องกันช่องโหว่พื้นฐาน เช่น SQL Injection, XSS, CSRF และปฏิบัติตามมาตรฐาน OWASP
- **Performance:** Optimization ทั้งความเร็ว (Loading Speed) และการจัดการหน่วยความจำ (Memory Management)
- **Responsive Design:** รองรับการแสดงผลทุกหน้าจอ (Mobile, Tablet, Desktop) แบบ Mobile-First
- **No Auto-Commits:** ห้ามใช้เครื่องมือหรือรันคำสั่ง Git Commit (`git add`, `git commit`) โดยเด็ดขาด ให้ทิ้งไฟล์ที่แก้ไขไว้ในสถานะ uncommitted เพื่อให้ผู้ใช้งานเป็นผู้ควบคุม Version Control ด้วยตัวเองทั้งหมด
- **No Auto-Deploy:** ห้ามรันคำสั่ง Deploy (`firebase deploy`) อัตโนมัติทุกครั้งที่อัปเดตโค้ด ให้ทำการ Deploy เฉพาะเมื่อผู้ใช้งานสั่งให้ Deploy อย่างชัดเจนเท่านั้น
- **Credit Economy & Multi-Agent Restriction:** ใช้เครดิตอย่างประหยัด หากไม่จำเป็นจริงๆ ไม่ต้องใช้ Multi-agent และต้องได้รับอนุญาตจากผู้ใช้งานก่อนเสมอ จึงจะสามารถทำงานที่มีโอกาสบริโภคหรือเผาเครดิตจำนวนมากได
- **Confirm Before Action & Ask Questions:** ก่อนจะทำการเขียนโค้ด ปรับแก้ หรือลงมือทำอะไรก็ตาม ต้องพูดคุย สอบถาม และยืนยันแนวทางกับผู้ใช้งานก่อนเสมอ หากมีส่วนใดไม่เข้าใจหรือมีข้อสงสัย ให้เอ่ยปากถามผู้ใช้งานโดยตรง ห้ามคิดเองทำเองหรือคาดเดาเจตนาเองโดยเด็ดขาด

## 🔄 2. กฎการ Refactor โค้ด (Code Refactoring Rules)
- **ทำความเข้าใจภาพรวม:** ทำความเข้าใจภาพรวมของโครงสร้างระบบและ Architecture ก่อนเริ่มทำการ Refactor
- **รักษาพฤติกรรมเดิมของระบบ:** การ Refactor ต้องรักษาฟังก์ชันการทำงานเดิม และทำให้ระบบต่างๆ ทำงานได้ถูกต้องเหมือนเดิมทุกประการ
- **ย่อยไฟล์และโมดูล:** ย่อยไฟล์ให้มีขนาดสั้นลง แยกส่วนการทำงานออกเป็นโมดูลย่อยๆ เพื่อให้ง่ายต่อการอ่าน และกลับมาแก้ไขปรับปรุงในอนาคต
- **ตรวจสอบผลลัพธ์:** ตรวจสอบและทดสอบผลลัพธ์หลังการ Refactor ให้มั่นใจว่าทำงานได้ตรงตามระบบเดิมอย่างแม่นยำ

## 🎨 3. กฎการจัดการ Style และ CSS (CSS & Styling Rules)
- **รวบรวมไฟล์ CSS:** ไฟล์ CSS ทั้งหมดที่เป็น Source Code ให้จัดเก็บรวบรวมไว้ในโฟลเดอร์ `css/` เดียวกัน
- **แยกไฟล์ Style ใหม่:** เมื่อมีการออกแบบการใช้ Style ใหม่ ให้จัดทำ Style นั้นแยกเป็นไฟล์ `.css` ให้อยู่ในโฟลเดอร์ `css/` แล้วเรียกใช้ (หรือ `@import`) เพื่อให้ง่ายต่อการดูแลและแก้ไขปรับปรุง
- **Strict No White Borders:** ห้ามใส่กรอบสีขาวหรือเส้นขอบสว่าง (เช่น `border border-white`, `border-slate-700` หรือเส้นขอบกรอบขาวใสรอบปุ่ม/องค์ประกอบ) ในองค์ประกอบ UI โดยเด็ดขาด ให้ใช้ดีไซน์ Frameless / Borderless ที่ใช้การเปลี่ยนสีพื้นหลัง (Background Tint) หรือความโปร่งแสงแทน

## 🧹 Clean Code & Behavior Preservation Rules (กฎการ Clean Code และรักษาพฤติกรรมเดิมของระบบ)
- **Clean Code & Zero Regression:** ทุกการเขียนโค้ด ปรับปรุง หรือทำ Clean Code ต้องเขียนโค้ดให้สะอาด มีระเบียบ อ่านง่าย อ่านเข้าใจได้ทันที (Readable & Maintainable) โดย **ห้ามกระทบต่อพฤติกรรมเดิม (Behavior Preservation), ฟังก์ชันเดิม หรือทำให้การทำงานใดๆ ของระบบเดิมเปลี่ยนแปลงหรือผิดเพี้ยนไปโดยเด็ดขาด**
- **รักษาความถูกต้องของการทำงาน (Preserve Existing Functionality):** การลบส่วนที่ไม่จำเป็น (Unused Code) หรือจัดระเบียบโครงสร้างใหม่ ต้องได้รับการตรวจสอบและทดสอบอย่างถี่ถ้วน ให้มั่นใจว่าระบบยังคงทำงานได้ถูกต้องตรงตามข้อกำหนดเดิมทุกประการ

## 🌐 4. กฎการจัดการ API และการเชื่อมต่อเครือข่าย (API & Network Management Rules)
- **Centralized Configuration:** ห้าม Hardcode URL Endpoints, Base URLs หรือ API Keys กระจายไว้ตามไฟล์คอมโพเนนต์หรือ View ต่างๆ โดยเด็ดขาด ข้อมูลการตั้งค่า API ทั้งหมดต้องจัดเก็บและเรียกใช้งานผ่าน `js/config/apiConfig.js` เท่านั้น เพื่อเป็น Single Source of Truth
- **Strict No God Object for APIs:** การรวมศูนย์ API ต้องทำในระดับ Configuration (`apiConfig.js`) และ Shared Helper (`HttpClient.js`, `SupabaseClient.js`) เท่านั้น **ห้ามสร้าง God Class เดียวที่รวมการเรียก API ข้ามทุกโดเมนไว้ด้วยกัน** โดยต้องคงการแยก Domain Services ตามหลัก Single Responsibility Principle (SRP) เช่น แยกการเงิน (Market), สภาพอากาศ (Weather), ฐานข้อมูล/ยืนยันตัวตน (Data/Auth) ออกจากกันอย่างชัดเจน
- **Standardized HTTP Client & Timeouts:** การส่ง Network Request ทุกครั้งต้องกำหนด Network Timeout กำกับเสมอ เพื่อป้องกันระบบค้างเมื่อการเชื่อมต่อมีปัญหา และใช้โมดูลกลาง (`HttpClient`) ในการจัดการ Fetch, Headers, AbortSignal และ Response Validation
- **Shared Caching Strategy:** ข้อมูลที่มีการเรียกใช้ซ้ำข้ามโมดูลและไม่ต้องดึงสดทุกวินาที (เช่น อัตราแลกเปลี่ยนค่าเงิน USD/THB หรือข้อมูลสภาพอากาศ) ต้องใช้กลไก In-Memory Cache (TTL) ที่แชร์ร่วมกัน เพื่อป้องกันการยิง Request ซ้ำซ้อนและประหยัด Quota ของ API ภายนอก
- **Resilience & Fallback Strategy:** Service ที่เรียกใช้งาน Third-Party API ภายนอก ต้องมีกลไกรับมือข้อผิดพลาด (Graceful Degradation / Fallback) เช่น การสลับไปใช้บริการสำรอง หรือใช้ค่าแคชเดิม เพื่อให้หน้าเว็บทำงานต่อไปได้อย่างราบรื่น
- **Singleton Client Providers:** การเชื่อมต่อ BaaS / Client SDK ภายนอก เช่น Supabase ต้องสร้างและส่งมอบผ่าน Singleton Provider (`SupabaseClient.js`) เพียงชุดเดียว ห้ามประกาศสร้าง Instance ซ้ำซ้อนข้ามหลายโมดูล

## ☁️ 5. กฎการจัดการข้อมูลซิงก์ข้ามอุปกรณ์ (Safe Sync Architecture)
- **Hydration Lock (ห้ามเขียนก่อนอ่าน):** เครื่องมือ (Tools) หรือ Service ต่างๆ ห้ามสั่งบันทึกข้อมูลเริ่มต้น (Initial Save/Auto-save) ขึ้น Cloud จนกว่าจะได้รับข้อมูลแรก (First Sync/Hydration) จาก Cloud ก่อนเสมอ เพื่อป้องกัน Localhost ส่งค่าว่างไปทับข้อมูลจริง
- **Content Validation Guard (ป้องกันการบันทึกค่าว่าง):** ห้ามส่งข้อมูลสถานะเริ่มต้นของแอป (Default/Empty State) ขึ้นไปทับ Cloud ต้องมีการใช้ฟังก์ชันตรวจสอบเนื้อหา (เช่น `hasRealContent`) เพื่อยืนยันว่าข้อมูลนั้นมีการถูกแก้ไข หรือมีเนื้อหาอยู่จริงๆ
- **Explicit Clear Bypass (การล้างข้อมูลอย่างตั้งใจ):** เมื่อผู้ใช้สั่งล้างข้อมูล (Clear All/Reset) ด้วยตัวเอง ให้แนบ Flag `isExplicitlyCleared: true` เข้าไปใน Payload หรือ Flag ของ Component ชั่วคราว เพื่อเป็นข้อยกเว้นให้ทะลุกฎ Content Guard และอนุญาตให้ลบข้อมูลบน Cloud ได้
- **Strict Equality & Timestamp:** การอัปเดตค่าเวลา (`updatedAt` = `Date.now()`) และสั่งบันทึก ต้องเกิดขึ้นเมื่อเนื้อหาภายในข้อมูล "มีการเปลี่ยนแปลงจริงๆ" เท่านั้น (Equality Check) ห้ามเตะ Timestamp อัปเดตเพียงเพราะมีการ Focus หรือเบลอช่อง Input โดยไม่ได้เปลี่ยนค่า


## 🗺️ 6. กฎการสร้างและอัปเดต CODEMAP (`.agents/CODEMAP.md`)
เป้าหมาย: ให้ Agent เข้าใจภาพรวมและเข้าถึงไฟล์ที่ต้องแก้ได้ตรงจุด โดยไม่ต้องไล่อ่านทั้งโปรเจกต์ทุกรอบ

**การอ่าน (Read First, Read Narrow)**
- **อ่าน `.agents/CODEMAP.md` ก่อนเริ่มงานทุกครั้ง** แล้วใช้มันหาว่าฟีเจอร์/ปัญหานั้นอยู่ไฟล์ไหน จากนั้นเปิดเฉพาะไฟล์และเฉพาะส่วนที่เกี่ยวข้อง (ใช้ grep / offset+limit) ห้ามไล่เปิดทุกไฟล์เพื่อ "ทำความเข้าใจภาพรวม"
- ห้ามอ่านโฟลเดอร์ที่ CODEMAP ระบุว่า "ไม่ต้องอ่าน" (เช่น `node_modules/`, `dist/`, `www/`)
- หากหาไม่เจอใน CODEMAP ให้ค้นหาเอง แล้ว **เติมสิ่งที่เจอลง CODEMAP** ก่อนจบงาน เพื่อให้รอบต่อไปไม่ต้องค้นซ้ำ
- หาก CODEMAP ขัดกับโค้ดจริง ให้เชื่อโค้ดจริง แล้วแก้ CODEMAP ให้ตรง

**การสร้าง (เมื่อยังไม่มี หรือเก่าจนใช้ไม่ได้)**
- สำรวจจาก entry point ลงไปตามเส้นทาง import (boot flow → feature → service) ไม่ต้องอ่านทุกไฟล์ แค่พอระบุหน้าที่ของแต่ละโมดูล
- ต้องมีอย่างน้อย: ภาพรวม/stack, คำสั่ง build-run-deploy, boot flow, ตาราง feature → ไฟล์ view → ไฟล์ logic, backend/ข้อมูล/API/storage key, conventions สำคัญ, โฟลเดอร์ที่ไม่ต้องอ่าน, ไฟล์ใหญ่ที่ควรอ่านเฉพาะส่วน
- เป็น "ตัวชี้" เท่านั้น: path + หน้าที่ 1 บรรทัด ห้ามคัดลอกโค้ดมาลง ไม่ใส่เลขบรรทัด (เก่าเร็ว) ใช้ชื่อไฟล์/ฟังก์ชันแทน ขนาดไฟล์ใหญ่ใช้ค่าประมาณ (`~1000`)
- ให้สั้นพออ่านจบในรอบเดียว หากยาวเกินให้ย่อรายละเอียดภายในโมดูล ไม่ใช่ตัดการชี้ทาง

**การอัปเดต (ทำในงานเดียวกัน ก่อนจบงาน ไม่ต้องรอให้ผู้ใช้สั่ง)**
- ต้องอัปเดตเมื่อ: เพิ่ม/ลบ/ย้าย/เปลี่ยนชื่อไฟล์หรือโมดูล, เพิ่ม/ลบ feature หรือ tab, เปลี่ยนหน้าที่ของไฟล์, เปลี่ยน Firestore/Supabase path, API endpoint, localStorage key, global (`window.*`), เปลี่ยนคำสั่ง build/deploy/dependency หลัก, หรือไฟล์ใหญ่ขึ้นจนควรอยู่ในรายการไฟล์ใหญ่
- ไม่ต้องอัปเดตเมื่อ: แก้ logic/สไตล์ภายในไฟล์เดิมโดยบทบาทของไฟล์ไม่เปลี่ยน
- แก้เฉพาะบรรทัดที่ได้รับผลกระทบ (Edit ตรงจุด) ห้าม rewrite ทั้งไฟล์
- ก่อนเขียน path ลง CODEMAP ต้องยืนยันว่าไฟล์นั้นมีอยู่จริง (Glob/ls) ห้ามเดา และเมื่อลบ/ย้ายไฟล์ต้องลบ path เก่าออกด้วย
- ท้ายงานแจ้งผู้ใช้สั้นๆ ว่าแก้ CODEMAP ส่วนไหน (หรือไม่ได้แก้เพราะไม่เข้าเงื่อนไข) — การแก้ CODEMAP ยังอยู่ภายใต้กฎ No Auto-Commits

## 🍎 7. กฎการรองรับระบบ iOS / Safari / WebKit (iOS Compatibility Rules)
- **Viewport & Safe Area:** `index.html` ต้องมี `viewport-fit=cover`, `theme-color`, และ `format-detection` (`telephone=no`) เสมอ; Layout หน้าจอหลัก, แถบแจ้งเตือน (`#toastContainer`, `.iab-guide-banner`, fallback banner) และ Modal Overlay ต้องเว้นระยะ `env(safe-area-inset-*)` เพื่อไม่ให้ Notch / Dynamic Island / Home Indicator บัง; ใช้ `100dvh` ควบคู่ fallback `100%` / `100svh`
- **Input & Virtual Keyboard:** บนอุปกรณ์ iOS/Touch (`@supports (-webkit-touch-callout: none)` และ `@media (pointer: coarse)`) ห้ามตั้ง `font-size` ของ `<input>`, `<select>`, `<textarea>` ต่ำกว่า `16px` เพื่อป้องกัน iOS Safari Auto-Zoom; ระบุ `inputmode`, `autocapitalize`, `autocorrect`, `spellcheck`, `enterkeyhint` ให้เหมาะกับชนิดข้อมูล; Modal ที่มี input ต้องเลื่อนได้ (`max-height` + `overflow-y: auto`) และรีเซ็ต `window.scrollTo(0, 0)` หลังปิดคีย์บอร์ดในหน้า full-screen (Lobby)
- **CSS & WebKit Touch Standards:** ห้ามใช้ `background-attachment: fixed` (ใช้ `scroll` บน WebKit เพราะจะซูมแตกบน iOS); ใส่ `-webkit-backdrop-filter` คู่ `backdrop-filter` และ `-webkit-user-select` คู่ `user-select` เสมอ; ใส่ `touch-action: manipulation` และ `-webkit-tap-highlight-color: transparent` กับปุ่ม/ตัวควบคุมที่แตะได้; ครอบ `:hover` ด้วย `@media (hover: hover)` เสมอ; ห้ามรวม selector สมัยใหม่ (เช่น `:has()`) ในกฎเดียวกับ fallback selector เพื่อไม่ให้ Safari รุ่นเก่าทิ้งกฎทั้งบล็อก; สไตล์ iOS รวมศูนย์ไว้ใน `css/ios-compat.css` (โดยต้องคงกฎ Strict No White Borders)
- **Audio & Media Policy:** ห้ามปลดล็อกเสียงบน iOS ด้วย `touchstart` เพียงอย่างเดียวหรือ `{ once: true }` แบบไม่ตรวจผล ต้องใช้เหตุการณ์ transient user activation (`touchend`, `pointerup`, `click`, `keydown`), ใช้ Web Audio API (`AudioContext` / `webkitAudioContext`) หรือ `<audio>` (`playsInline`) ที่ `muted = true` ระหว่าง unlock และสามารถ re-arm listener ได้หากติด `NotAllowedError`
- **Clipboard, Storage & Lifecycle:** การคัดลอกข้อความต้องผ่าน `ClipboardService` (มี fallback แบบ iOS-safe `textarea` `readonly` + `setSelectionRange`); การอ่าน/เขียน `localStorage` และ `sessionStorage` ทุกจุดต้องครอบด้วย `try/catch`; การตรวจ iOS ต้องครอบคลุม iPadOS 13+ (`/Macintosh/i` + `navigator.maxTouchPoints > 1`); และการรับมือการพักหน้าจอ/BFCache ผ่าน `visibilitychange` / `pageshow` / `focus` ต้องปลุกการเชื่อมต่อ (`ensureConnection()`) ทั้งฝั่ง GM และ Player พร้อมป้องกันการยิงซ้ำซ้อน