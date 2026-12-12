// Rasterize www/icon.svg into Android mipmap launcher icons.
// Run AFTER `npx cap add android` (requires android/app/src/main/res).
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'www', 'icon.svg');
const res = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res');
const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };

if (!fs.existsSync(res)) { console.error('Android res dir not found:', res); process.exit(1); }

(async () => {
  for (const [dpi, px] of Object.entries(sizes)) {
    const dir = path.join(res, `mipmap-${dpi}`);
    fs.mkdirSync(dir, { recursive: true });
    const png = await sharp(src, { density: 300 }).resize(px, px).png().toBuffer();
    fs.writeFileSync(path.join(dir, 'ic_launcher.png'), png);
    fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), png);
    console.log(`mipmap-${dpi}/ic_launcher.png ${px}x${px} OK`);
  }
})();
