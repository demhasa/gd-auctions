/**
 * Generates PWA icons, favicon, Apple touch icon and the Open Graph image from the official
 * G&D symbol (public/brand/gd-mark.svg). Run: npm run assets:icons
 */
import fs from "node:fs";
import sharp from "sharp";

const OUT = "public/icons";
fs.mkdirSync(OUT, { recursive: true });
const d = fs.readFileSync("public/brand/gd-mark.svg", "utf8").match(/d="([^"]+)"/)[1];
const INK = "#15171a";
const BRAND = "#ffcc01";

/** Symbol (809×619) centred on an ink background; `scale` = symbol width / canvas width. */
function iconSvg(size, { scale = 0.62, radius = 0.22, bar = true } = {}) {
  const w = size * scale;
  const h = (w * 619) / 809;
  const x = (size - w) / 2;
  const y = (size - h) / 2 - (bar ? size * 0.03 : 0);
  const k = w / 809;
  const r = size * radius;
  const barH = size * 0.035;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${r}" fill="${INK}"/>
  <g transform="translate(${x} ${y}) scale(${k})"><path fill="${BRAND}" d="${d}"/></g>
  ${bar ? `<rect x="${size * 0.3}" y="${size * 0.82}" width="${size * 0.4}" height="${barH}" rx="${barH / 2}" fill="#ffffff" opacity="0.9"/>` : ""}
</svg>`;
}

const jobs = [
  ["icon-192.png", 192, {}],
  ["icon-512.png", 512, {}],
  ["maskable-512.png", 512, { scale: 0.5, radius: 0, bar: false }],
  ["maskable-192.png", 192, { scale: 0.5, radius: 0, bar: false }],
  ["apple-touch-icon.png", 180, { radius: 0, scale: 0.6 }],
  ["favicon-32.png", 32, { scale: 0.78, radius: 0.2, bar: false }],
];
for (const [name, size, opts] of jobs) {
  await sharp(Buffer.from(iconSvg(size, opts))).png().toFile(`${OUT}/${name}`);
  console.log("wrote", name);
}
fs.writeFileSync(`${OUT}/icon.svg`, iconSvg(64, { scale: 0.74, radius: 0.2, bar: false }));

// Open Graph image (1200×630) from the hero photograph.
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="${INK}" stop-opacity="0.96"/><stop offset="0.65" stop-color="${INK}" stop-opacity="0.6"/><stop offset="1" stop-color="${INK}" stop-opacity="0.15"/></linearGradient></defs>
  <rect width="1200" height="630" fill="url(#g)"/>
  <g transform="translate(80 150) scale(0.11)"><path fill="${BRAND}" d="${d}"/></g>
  <text x="80" y="300" font-family="Arial, Helvetica, sans-serif" font-size="78" font-weight="800" fill="#fff">GD Auctions</text>
  <text x="80" y="370" font-family="Arial, Helvetica, sans-serif" font-size="34" fill="#dadde1">The B2B Marketplace for Heavy Machinery</text>
  <text x="80" y="420" font-family="Arial, Helvetica, sans-serif" font-size="26" fill="${BRAND}">Der digitale Marktplatz für Baumaschinen und Nutzfahrzeuge.</text>
  <rect x="80" y="470" width="160" height="8" fill="${BRAND}"/>
</svg>`;
await sharp("public/images/machines/hero-site-1.jpg")
  .resize(1200, 630, { fit: "cover", position: "right" })
  .composite([{ input: Buffer.from(og) }])
  .jpeg({ quality: 82 })
  .toFile("public/images/og.jpg");
console.log("wrote og.jpg");
