# NEO BAY — Open World Driving Game

เกมขับรถ open world สไตล์ GTA ด้วย Three.js + Capacitor เล่นได้ทั้งเบราว์เซอร์ (PWA) และสร้าง APK Android ผ่าน GitHub Actions

## ฟีเจอร์

- เมืองใหญ่ 12x12 บล็อก ตึกสุ่มหลากหลาย สวน ต้นไม้ เสาไฟ ถนนจริง
- ระบบขับรถ ขึ้น/ลงรถกด E เบรกมือ ชนตึกแล้วเด้ง+ลด HP รถจราจร AI 40+ คัน
- NPC คนเดินถนน
- เนื้อเรื่อง 5 บทภาษาไทย จบแล้วเข้าโหมด Free Roam
- ระบบกลางวัน-กลางคืน ปรับเวลาได้ในตั้งค่า
- รองรับมือถือ มี Joystick + ปุ่ม GAS/BRAKE/E
- HUD ครบ Speedometer มินิแมพ เงิน HP นาฬิกา

## เล่นบนเบราว์เซอร์

    npx serve www

โหลด three.js จาก CDN ต้องต่อเน็ตครั้งแรก

## สร้าง APK

Workflow อยู่ที่ root ชื่อ build-apk.yml ให้ย้ายไป .github/workflows/ แล้ว push:

    git clone https://github.com/sorry377/neo-bay.git
    cd neo-bay
    mkdir -p .github/workflows
    git mv build-apk.yml .github/workflows/build-apk.yml
    git commit -m "ci: move workflow"
    git push

แล้วไปแท็บ Actions รอ build 5-8 นาที ดาวน์โหลด artifact neo-bay-apk มาติดตั้งได้เลย (debug APK)

### Build เองในเครื่อง

    npm install
    npx cap add android
    node scripts/make-icons.js
    npx cap sync android
    cd android && ./gradlew assembleDebug

## การควบคุม

- เดิน/ขับ: WASD หรือ joystick
- ขึ้น-ลงรถ: E
- วิ่ง: Shift เบรกมือ: Space
- กล้อง: ลากเมาส์/ลากครึ่งขวาจอมือถือ
- ตั้งค่า: Esc

## โครงสร้าง

    www/           เกม web app (index.html css/ js/ manifest.json icon.svg)
    scripts/       สคริปต์แปลงไอคอน SVG เป็น Android mipmap
    build-apk.yml  CI workflow (ย้ายไป .github/workflows/)
    capacitor.config.json, package.json

## หมายเหตุ

- APK เป็น debug build ต้อง sign ด้วย keystore เองถ้าจะขึ้น Play Store
- ปรับขนาดเมืองได้ที่ GRID และ BLOCK ใน www/js/game.js
- อยาก offline สนิท ให้ vendor three.js แล้วแก้ importmap ใน index.html

## License

MIT
