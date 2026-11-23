/**
 * Downloads the curated, freely licensed machinery photos used by the demo seed from
 * Wikimedia Commons and records author + licence for attribution (database/image-credits.json).
 * Run once: node scripts/fetch-commons-images.mjs
 */
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const UA = "GDAuctionsUniversityProject/1.0 (educational; https://github.com/demhasa/gd-auctions)";
const OUT = path.resolve("public/images/machines");
const CREDITS = path.resolve("database/image-credits.json");

const FILES = {
  "liebherr-r936-1": "File:Liebherr R 936.jpg",
  "liebherr-r936-2": "File:Liebherr R 936 Litronic (54877214370).jpg",
  "liebherr-r936-3": "File:Liebherr R 936 (49922072686).jpg",
  "cat-320-1": "File:Caterpillar 320.jpg",
  "cat-320-2": "File:CAT 320.excavator.jpg",
  "takeuchi-tb290-1": "File:Takeuchi TB290.jpg",
  "takeuchi-tb290-2": "File:Takeuchi TB290 - Arlington, MA.jpg",
  "takeuchi-tb290-3": "File:Takeuchi TB290-2.jpg",
  "arocs-3251-1": "File:Mercedes-Benz Arocs 3251 (54904431351).jpg",
  "arocs-3251-2": "File:Mercedes-Benz Arocs 3251 (50423027186).jpg",
  "man-tgs-1": "File:MAN TGS 26.480. Free image Spielvogel 1.JPG",
  "man-tgs-2": "File:MAN TGS 26.480. Free image Spielvogel 2.JPG",
  "man-tgs-3": "File:MAN TGS 26.480 dump truck.JPG",
  "daf-xf-1": "File:DAF XF 530 FTG.jpg",
  "daf-xf-2": "File:90th anniversary edition DAF XF 530.jpg",
  "bomag-bw213-1": "File:Bomag BW 213 DH single drum roller p1.JPG",
  "bomag-bw213-2": "File:Bomag BW 213 DH am neuen Autobahnanschluss Böblingen-Sindelfingen 03.jpg",
  "bomag-bw213-3": "File:Bomag BW 213 DH single drum roller p3.JPG",
  "wirtgen-w210-1": "File:Wirtgen Asphaltfräse W 210 (1).jpg",
  "wirtgen-w210-2": "File:Wirtgen Asphaltfräse W 210 (4).jpg",
  "wirtgen-w200-1": "File:Wirtgen W 200 i.jpg",
  "liebherr-l566-1": "File:Liebherr L 566 2plus2 (51862143374).jpg",
  "bomag-tandem-1": "File:Bomag Tandem Roller 02.JPG",
  "hero-site-1": "File:Liebherr 936, Chantier «Beim ale Kierfecht», Sandweiler-101.jpg",
  "hero-site-2": "File:Liebherr 936, Chantier SIDEST, Sandweiler-102.jpg",
};

const strip = (html = "") => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

const u = new URL("https://commons.wikimedia.org/w/api.php");
Object.entries({
  action: "query", format: "json", prop: "imageinfo", iiprop: "url|extmetadata|size", iiurlwidth: "1600",
  titles: Object.values(FILES).join("|"),
}).forEach(([k, v]) => u.searchParams.set(k, v));
const res = await fetch(u, { headers: { "User-Agent": UA } });
const json = await res.json();
const byTitle = new Map();
for (const p of Object.values(json.query.pages)) byTitle.set(p.title, p);
// Commons normalises titles (e.g. underscores); map back via the "normalized" list.
for (const n of json.query.normalized ?? []) byTitle.set(n.from, byTitle.get(n.to));

await fs.mkdir(OUT, { recursive: true });
const credits = {};
for (const [key, title] of Object.entries(FILES)) {
  const page = byTitle.get(title);
  const info = page?.imageinfo?.[0];
  if (!info) { console.warn("missing", title); continue; }
  const m = info.extmetadata ?? {};
  const license = m.LicenseShortName?.value ?? "unknown";
  if (!/^(CC0|CC BY|CC-BY|Public domain|PD)/i.test(license)) { console.warn("skip licence", license, title); continue; }
  await new Promise((r) => setTimeout(r, 1200));
  const img = await fetch(info.thumburl ?? info.url, { headers: { "User-Agent": UA } });
  if (!img.ok) { console.warn("download failed", img.status, title); continue; }
  const buf = Buffer.from(await img.arrayBuffer());
  const file = path.join(OUT, `${key}.jpg`);
  const meta = await sharp(buf).rotate().resize({ width: 1600, withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toFile(file);
  credits[key] = {
    file: `/images/machines/${key}.jpg`,
    width: meta.width,
    height: meta.height,
    title: page.title,
    source: info.descriptionurl,
    author: strip(m.Artist?.value) || "Unknown",
    license,
    licenseUrl: m.LicenseUrl?.value ?? null,
  };
  console.log(`${key}: ${meta.width}x${meta.height} ${license} — ${credits[key].author}`);
}
await fs.writeFile(CREDITS, JSON.stringify(credits, null, 2) + "\n");
console.log(`\n${Object.keys(credits).length} images saved.`);
