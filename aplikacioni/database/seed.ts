/**
 * GD Auctions — demo seed.
 *
 *   npm run db:seed -- --reset
 *
 * Wipes ALL application data and recreates the demo companies, listings, auctions, bids,
 * messages and notifications. Without --reset it refuses to run on a non-empty database.
 * The admin account is taken from ADMIN_EMAIL / ADMIN_PASSWORD and is never printed.
 */
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { sql } from "drizzle-orm";
import ws from "ws";
import * as s from "../src/lib/db/schema";
import { CATEGORY_DEFINITIONS } from "../src/lib/categories";
import { hashPassword } from "../src/lib/auth/password";
import { DEFAULT_SETTINGS } from "../src/lib/services/settings-defaults";
import { makePdf } from "./pdf";

config({ path: ".env.local" });
neonConfig.webSocketConstructor = ws;

const RESET = process.argv.includes("--reset");
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not configured.");
const pool = new Pool({ connectionString: url });
const db = drizzle(pool, { schema: s });

export const DEMO_PASSWORDS = {
  seller: "GDdemo-Seller-2026",
  buyer: "GDdemo-Buyer-2026",
  buyer2: "GDdemo-Buyer2-2026",
};

const H = 3_600_000;
const now = Date.now();
const ago = (hours: number) => new Date(now - hours * H);
const ahead = (hours: number) => new Date(now + hours * H);
const credits: Record<string, { file: string; width: number; height: number; author: string; license: string; source: string }> =
  JSON.parse(fs.readFileSync(path.resolve("database/image-credits.json"), "utf8"));
const credit = (key: string) => {
  const c = credits[key];
  return `${c.author} · ${c.license} · Wikimedia Commons`;
};

async function main() {
  const existing = await db.select({ n: sql<number>`count(*)::int` }).from(s.users);
  if (existing[0].n > 0 && !RESET) {
    console.error("Database is not empty. Re-run with --reset to wipe and reseed (destroys all data).");
    process.exit(1);
  }
  if (RESET) {
    console.log("Resetting all tables…");
    const tables = await db.execute<{ tablename: string }>(
      sql`select tablename from pg_tables where schemaname = 'public' and tablename not like '__drizzle%'`,
    );
    const list = tables.rows.map((t) => `"${t.tablename}"`).join(", ");
    // TRUNCATE does not fire row-level triggers, so the immutable-bid trigger is not involved.
    await db.execute(sql.raw(`truncate ${list} restart identity cascade`));
  }

  /* ── platform settings & categories ── */
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await db.insert(s.platformSettings).values({ key, value: value as never });
  }
  const cats: Record<string, string> = {};
  for (const [i, c] of CATEGORY_DEFINITIONS.entries()) {
    const [row] = await db
      .insert(s.machineryCategories)
      .values({ ...c, sortOrder: i })
      .returning({ id: s.machineryCategories.id });
    cats[c.slug] = row.id;
  }

  /* ── companies & users ── */
  async function company(values: typeof s.companies.$inferInsert) {
    const [row] = await db.insert(s.companies).values(values).returning();
    return row;
  }
  async function user(email: string, fullName: string, password: string, companyId: string | null, extra: Partial<typeof s.users.$inferInsert> = {}) {
    const [row] = await db
      .insert(s.users)
      .values({ email, fullName, passwordHash: await hashPassword(password), ...extra })
      .returning();
    if (companyId) await db.insert(s.companyMembers).values({ companyId, userId: row.id, memberRole: "OWNER" });
    return row;
  }

  const muster = await company({
    slug: "muster-maschinenhandel",
    legalName: "Muster Maschinenhandel GmbH",
    role: "SELLER",
    street: "Industriestraße 14",
    postalCode: "85748",
    city: "Garching bei München",
    country: "DE",
    vatId: "DE999999999",
    registerCourt: "Amtsgericht München (Demo)",
    registerNumber: "HRB 000001 (Demo)",
    website: "https://example.com",
    businessEmail: "verkauf@muster-maschinenhandel.example",
    phone: "+49 89 0000000 (Demo)",
    contactPerson: "Max Mustermann",
    description:
      "Demo seller. Family-run dealer for used construction machinery and commercial vehicles in Upper Bavaria. Trade-ins, fleet sales and machine sourcing for contractors.",
    verificationStatus: "VERIFIED",
    verifiedAt: ago(24 * 120),
    contactVisibility: "AFTER_APPROVAL",
    isDemo: true,
    createdAt: ago(24 * 130),
  });
  const gd = await company({
    slug: "gd-baumaschinen",
    legalName: "G&D Baumaschinen und Nutzfahrzeug GmbH",
    tradeName: "G&D Baumaschinen",
    role: "BUYER",
    street: "Weinbergstraße 2",
    postalCode: "84431",
    city: "Heldenstein",
    country: "DE",
    website: "https://gdbaumaschinen.de",
    businessEmail: "info@gdbaumaschinen.de",
    contactPerson: "G&D Einkauf",
    description:
      "Sales, rental and purchase of construction machinery and commercial vehicles — with a focus on excavators and trucks. Spare parts, maintenance and advice from Heldenstein, Bavaria.",
    logoUrl: "/brand/gd-mark.svg",
    verificationStatus: "VERIFIED",
    verifiedAt: ago(24 * 90),
    isDemo: true,
    createdAt: ago(24 * 95),
  });
  const huber = await company({
    slug: "huber-tiefbau",
    legalName: "Huber Tiefbau GmbH & Co. KG",
    role: "BUYER",
    street: "Am Gewerbepark 7",
    postalCode: "93055",
    city: "Regensburg",
    country: "DE",
    businessEmail: "einkauf@huber-tiefbau.example",
    phone: "+49 941 0000000 (Demo)",
    contactPerson: "Thomas Huber",
    description: "Demo buyer. Civil engineering and pipeline construction in Eastern Bavaria.",
    verificationStatus: "VERIFIED",
    verifiedAt: ago(24 * 60),
    isDemo: true,
    createdAt: ago(24 * 62),
  });
  const kraemer = await company({
    slug: "kraemer-bau",
    legalName: "Krämer Bau GmbH",
    role: "BUYER",
    street: "Lindenweg 22",
    postalCode: "86150",
    city: "Augsburg",
    country: "DE",
    businessEmail: "maschinen@kraemer-bau.example",
    contactPerson: "Sabine Krämer",
    description: "Demo buyer. Road construction and earthworks.",
    verificationStatus: "VERIFIED",
    verifiedAt: ago(24 * 40),
    isDemo: true,
    createdAt: ago(24 * 41),
  });
  const nordbau = await company({
    slug: "nordbau-logistik",
    legalName: "Nordbau Logistik GmbH",
    role: "SELLER",
    street: "Hafenstraße 101",
    postalCode: "28217",
    city: "Bremen",
    country: "DE",
    businessEmail: "fuhrpark@nordbau-logistik.example",
    contactPerson: "Jan Petersen",
    description: "Demo seller. Fleet operator renewing its construction-logistics fleet.",
    verificationStatus: "VERIFIED",
    verifiedAt: ago(24 * 75),
    contactVisibility: "VERIFIED_COMPANIES",
    phone: "+49 421 0000000 (Demo)",
    isDemo: true,
    createdAt: ago(24 * 80),
  });
  const schmidt = await company({
    slug: "schmidt-erdbau",
    legalName: "Schmidt Erdbau KG",
    role: "SELLER",
    street: "Feldstraße 3",
    postalCode: "90402",
    city: "Nürnberg",
    country: "DE",
    vatId: "DE999999998",
    registerCourt: "Amtsgericht Nürnberg (Demo)",
    registerNumber: "HRA 000002 (Demo)",
    businessEmail: "info@schmidt-erdbau.example",
    contactPerson: "Peter Schmidt",
    verificationStatus: "PENDING_REVIEW",
    isDemo: true,
    createdAt: ago(20),
  });

  const sellerUser = await user("seller@demo.gd-auctions.de", "Max Mustermann", DEMO_PASSWORDS.seller, muster.id, { isDemo: true });
  const buyerUser = await user("buyer@demo.gd-auctions.de", "G&D Demo-Einkauf", DEMO_PASSWORDS.buyer, gd.id, { isDemo: true });
  const buyer2User = await user("buyer2@demo.gd-auctions.de", "Thomas Huber", DEMO_PASSWORDS.buyer2, huber.id, { isDemo: true });
  const randomPw = () => randomBytes(24).toString("base64url");
  const kraemerUser = await user("kraemer@demo.gd-auctions.de", "Sabine Krämer", randomPw(), kraemer.id, { isDemo: true });
  const nordbauUser = await user("nordbau@demo.gd-auctions.de", "Jan Petersen", randomPw(), nordbau.id, { isDemo: true });
  const schmidtUser = await user("schmidt@demo.gd-auctions.de", "Peter Schmidt", randomPw(), schmidt.id, { isDemo: true });
  const demoUsers = [sellerUser, buyerUser, buyer2User, kraemerUser, nordbauUser, schmidtUser];

  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  let adminId: string | null = null;
  if (adminEmail && adminPassword && adminPassword.length >= 12) {
    const admin = await user(adminEmail, "Platform Administrator", adminPassword, null, { platformRole: "ADMIN" });
    adminId = admin.id;
  } else {
    console.warn("ADMIN_EMAIL / ADMIN_PASSWORD (≥12 chars) not set — no administrator created.");
  }

  // Demo addresses are not real mailboxes: e-mail notifications stay off for demo users.
  for (const u of demoUsers) {
    for (const type of s.NOTIFICATION_TYPES) {
      await db.insert(s.notificationPreferences).values({ userId: u.id, type, inApp: true, email: false });
    }
  }

  /* ── verification history ── */
  for (const [c, by, at] of [
    [muster, sellerUser, 24 * 121],
    [gd, buyerUser, 24 * 91],
    [huber, buyer2User, 24 * 61],
    [kraemer, kraemerUser, 24 * 41],
    [nordbau, nordbauUser, 24 * 76],
  ] as const) {
    await db.insert(s.companyVerifications).values({
      companyId: c.id,
      status: "APPROVED",
      submittedBy: by.id,
      submittedAt: ago(at),
      snapshot: { legalName: c.legalName, street: c.street, postalCode: c.postalCode, city: c.city, vatId: c.vatId },
      reviewerId: adminId,
      reviewedAt: ago(at - 20),
      decisionNote: "Demo data: approved during seeding.",
    });
  }
  const regPdf = makePdf("Handelsregisterauszug (Demo)", [
    "# Schmidt Erdbau KG",
    "Amtsgericht Nürnberg · HRA 000002 (fictitious)",
    "Sitz: Nürnberg",
    "Persönlich haftender Gesellschafter: Peter Schmidt",
    "",
    "This document is sample data for the GD Auctions verification workflow.",
  ]);
  const [regFile] = await db
    .insert(s.storedFiles)
    .values(fileRow(regPdf, "handelsregister-demo.pdf", "application/pdf", "VERIFICATION_DOCUMENT", schmidt.id, schmidtUser.id))
    .returning();
  const [pendingV] = await db
    .insert(s.companyVerifications)
    .values({
      companyId: schmidt.id,
      submittedBy: schmidtUser.id,
      submittedAt: ago(18),
      applicantNote: "We want to sell two excavators from our own fleet.",
      snapshot: {
        legalName: schmidt.legalName,
        street: schmidt.street,
        postalCode: schmidt.postalCode,
        city: schmidt.city,
        country: schmidt.country,
        vatId: schmidt.vatId,
        registerCourt: schmidt.registerCourt,
        registerNumber: schmidt.registerNumber,
        businessEmail: schmidt.businessEmail,
        contactPerson: schmidt.contactPerson,
      },
      viesError: "NOT_CHECKED_IN_SEED",
    })
    .returning();
  await db.insert(s.companyVerificationDocuments).values({ verificationId: pendingV.id, fileId: regFile.id, docType: "TRADE_REGISTER" });

  /* ── machinery ── */
  type MachineSeed = {
    key: string;
    seller: typeof muster;
    by: typeof sellerUser;
    category: string;
    title: string;
    manufacturer: string;
    model: string;
    year: number;
    hours?: number;
    km?: number;
    serial: string;
    city: string;
    zip: string;
    condition: (typeof s.CONDITIONS)[number];
    conditionNotes: string;
    description: string;
    saleType: "AUCTION" | "FIXED_PRICE";
    fixedPrice?: string;
    negotiable?: boolean;
    status: (typeof s.LISTING_STATUSES)[number];
    publishedHoursAgo?: number;
    views: number;
    images: string[];
    captions?: string[];
    attrs: Record<string, string | number>;
  };
  const machines: Record<string, { id: string; title: string; seller: string }> = {};
  async function machine(m: MachineSeed) {
    const [row] = await db
      .insert(s.machinery)
      .values({
        sellerCompanyId: m.seller.id,
        createdBy: m.by.id,
        categoryId: cats[m.category],
        title: m.title,
        manufacturer: m.manufacturer,
        model: m.model,
        year: m.year,
        operatingHours: m.hours ?? null,
        mileageKm: m.km ?? null,
        serialNumber: m.serial,
        locationCity: m.city,
        locationPostalCode: m.zip,
        country: "DE",
        condition: m.condition,
        conditionNotes: m.conditionNotes,
        description: m.description,
        saleType: m.saleType,
        fixedPrice: m.fixedPrice ?? null,
        priceNegotiable: m.negotiable ?? false,
        status: m.status,
        publishedAt: m.publishedHoursAgo !== undefined ? ago(m.publishedHoursAgo) : null,
        viewCount: m.views,
        createdAt: ago((m.publishedHoursAgo ?? 2) + 3),
      })
      .returning();
    for (const [i, key] of m.images.entries()) {
      const c = credits[key];
      await db.insert(s.machineryImages).values({
        machineryId: row.id,
        url: c.file,
        position: i,
        isMain: i === 0,
        width: c.width,
        height: c.height,
        caption: m.captions?.[i] ?? null,
        credit: credit(key),
      });
    }
    const def = CATEGORY_DEFINITIONS.find((c) => c.slug === m.category)!;
    for (const [key, value] of Object.entries(m.attrs)) {
      const d = def.attributeSchema.find((a) => a.key === key);
      if (!d) throw new Error(`Unknown attribute ${key} for ${m.category}`);
      await db.insert(s.machineryAttributes).values({
        machineryId: row.id,
        key,
        valueNumber: d.type === "number" ? String(value) : null,
        valueText: d.type === "number" ? null : String(value),
        unit: d.unit ?? null,
      });
    }
    machines[m.key] = { id: row.id, title: m.title, seller: m.seller.id };
    return row;
  }

  await machine({
    key: "r936",
    seller: muster,
    by: sellerUser,
    category: "crawler-excavators",
    title: "Liebherr R 936 Litronic — 2019, 6,850 h, OilQuick, hammer line",
    manufacturer: "Liebherr",
    model: "R 936 Litronic",
    year: 2019,
    hours: 6850,
    serial: "WLHZ0936DEMO00001",
    city: "Garching bei München",
    zip: "85748",
    condition: "GOOD",
    conditionNotes:
      "Normal wear for the hours. Undercarriage approx. 60 %. Small dent on the counterweight (rear left), see photo 3. No known leaks.",
    description:
      "Liebherr R 936 Litronic crawler excavator from a regional earthworks contractor, serviced at authorised Liebherr workshops.\n\nEquipment: OilQuick OQ70/55 quick coupler, hammer and shear hydraulics, Liebherr LiDAT telematics, rear and side cameras, automatic central lubrication, air conditioning, 2.0 m³ digging bucket and 2.2 m ditch cleaning bucket included.\n\nReason for sale: fleet renewal.",
    saleType: "AUCTION",
    status: "ACTIVE",
    publishedHoursAgo: 52,
    views: 412,
    images: ["liebherr-r936-1", "liebherr-r936-2", "liebherr-r936-3", "hero-site-1"],
    captions: ["3/4 front view", "Side view with OilQuick coupler", "Working with demolition grab", "On site"],
    attrs: {
      operating_weight_kg: 36500,
      engine_manufacturer: "Liebherr",
      engine_power_kw: 200,
      bucket_capacity_m3: 2.0,
      max_digging_depth_m: 7.3,
      track_condition_pct: 60,
      undercarriage_condition: "GOOD",
      hydraulic_configuration: "Hammer & shear line, 2 additional control circuits",
      quick_coupler: "OilQuick OQ70/55",
      emission_stage: "STAGE_V",
    },
  });
  await machine({
    key: "cat320",
    seller: muster,
    by: sellerUser,
    category: "crawler-excavators",
    title: "Caterpillar 320 GC — 2020, 4,200 h, 2D grade control",
    manufacturer: "Caterpillar",
    model: "320 GC",
    year: 2020,
    hours: 4200,
    serial: "CAT0320GDEMO0002",
    city: "Rosenheim",
    zip: "83022",
    condition: "VERY_GOOD",
    conditionNotes: "Very well maintained. Tracks approx. 75 %. Minor scratches on the boom.",
    description:
      "Cat 320 GC with Cat Grade 2D, LED work lights, rear-view camera, hydraulic quick coupler and 1.1 m³ bucket. Full Cat dealer service history (see documents).",
    saleType: "AUCTION",
    status: "ACTIVE",
    publishedHoursAgo: 140,
    views: 538,
    images: ["cat-320-1"],
    attrs: {
      operating_weight_kg: 21500,
      engine_manufacturer: "Cat",
      engine_power_kw: 110,
      bucket_capacity_m3: 1.1,
      max_digging_depth_m: 6.7,
      track_condition_pct: 75,
      undercarriage_condition: "GOOD",
      hydraulic_configuration: "Hammer line, quick coupler circuit",
      emission_stage: "STAGE_V",
    },
  });
  await machine({
    key: "tb290",
    seller: muster,
    by: sellerUser,
    category: "compact-excavators",
    title: "Takeuchi TB290 — 2021, 1,950 h, powertilt, rubber tracks",
    manufacturer: "Takeuchi",
    model: "TB290",
    year: 2021,
    hours: 1950,
    serial: "TAK290DEMO000003",
    city: "Garching bei München",
    zip: "85748",
    condition: "VERY_GOOD",
    conditionNotes: "Rubber tracks replaced at 1,600 h. No damage.",
    description: "Takeuchi TB290 midi excavator with powertilt, Lehnhoff MS08 coupler, 3 buckets, dozer blade, cab heating.",
    saleType: "AUCTION",
    status: "ACTIVE",
    publishedHoursAgo: 20,
    views: 167,
    images: ["takeuchi-tb290-1", "takeuchi-tb290-2"],
    attrs: {
      operating_weight_kg: 8600,
      engine_manufacturer: "Yanmar",
      engine_power_kw: 49,
      bucket_capacity_m3: 0.29,
      max_digging_depth_m: 4.6,
      track_condition_pct: 85,
      undercarriage_condition: "GOOD",
      quick_coupler: "Lehnhoff MS08",
      emission_stage: "STAGE_V",
    },
  });
  await machine({
    key: "arocs",
    seller: nordbau,
    by: nordbauUser,
    category: "tipper-trucks",
    title: "Mercedes-Benz Arocs 3251 8x4 — vacuum excavator body, 2018",
    manufacturer: "Mercedes-Benz",
    model: "Arocs 3251",
    year: 2018,
    km: 238000,
    serial: "WDB9640DEMO00004",
    city: "Bremen",
    zip: "28217",
    condition: "GOOD",
    conditionNotes: "Body and chassis in good condition. Next inspection (HU) due 05/2027.",
    description:
      "Mercedes-Benz Arocs 3251 8x4 with suction excavator superstructure, 12 m³ tank, 2 x vacuum pumps. Regularly serviced at Mercedes-Benz Trucks.",
    saleType: "FIXED_PRICE",
    fixedPrice: "128000.00",
    negotiable: true,
    status: "ACTIVE",
    publishedHoursAgo: 96,
    views: 289,
    images: ["arocs-3251-1", "arocs-3251-2"],
    attrs: {
      engine_power_kw: 375,
      euro_standard: "EURO_6",
      transmission: "AUTOMATED",
      axle_configuration: "8x4",
      gross_vehicle_weight_kg: 32000,
      body_type: "Vacuum excavator (Saugbagger)",
      first_registration: "03/2018",
    },
  });
  await machine({
    key: "man",
    seller: muster,
    by: sellerUser,
    category: "tipper-trucks",
    title: "MAN TGS 26.480 6x4 BL — Meiller three-way tipper, 2017",
    manufacturer: "MAN",
    model: "TGS 26.480",
    year: 2017,
    km: 312000,
    serial: "WMA26SZZDEMO0005",
    city: "Landshut",
    zip: "84028",
    condition: "USED",
    conditionNotes: "Tipper body with usual scratches and dents. Clutch replaced 2024.",
    description: "MAN TGS 26.480 6x4 BL with Meiller three-way tipper, Bordmatik, hydraulic tailgate, TipMatic transmission.",
    saleType: "AUCTION",
    status: "ACTIVE",
    publishedHoursAgo: 24 * 8,
    views: 351,
    images: ["man-tgs-3", "man-tgs-1", "man-tgs-2"],
    attrs: {
      engine_power_kw: 353,
      euro_standard: "EURO_6",
      transmission: "AUTOMATED",
      axle_configuration: "6x4",
      gross_vehicle_weight_kg: 26000,
      body_type: "Three-way tipper (Meiller)",
      first_registration: "06/2017",
    },
  });
  await machine({
    key: "daf",
    seller: muster,
    by: sellerUser,
    category: "tractor-units",
    title: "DAF XF 530 FTG 6x2 Space Cab — 2021, 410,000 km",
    manufacturer: "DAF",
    model: "XF 530 FTG",
    year: 2021,
    km: 410000,
    serial: "XLRTEH4300DEMO06",
    city: "Garching bei München",
    zip: "85748",
    condition: "GOOD",
    conditionNotes: "Full DAF service history. Tyres approx. 50 %.",
    description: "DAF XF 530 FTG 6x2 Space Cab, hydraulic kit, retarder, ACC, lane assist, 2 bunks.",
    saleType: "FIXED_PRICE",
    fixedPrice: "62500.00",
    negotiable: true,
    status: "ACTIVE",
    publishedHoursAgo: 72,
    views: 198,
    images: ["daf-xf-1", "daf-xf-2"],
    attrs: {
      engine_power_kw: 390,
      euro_standard: "EURO_6",
      transmission: "AUTOMATED",
      axle_configuration: "6x2",
      gross_vehicle_weight_kg: 26000,
      body_type: "Tractor unit with hydraulic kit",
      first_registration: "04/2021",
    },
  });
  await machine({
    key: "bw213",
    seller: muster,
    by: sellerUser,
    category: "rollers",
    title: "Bomag BW 213 D-5 single drum roller — 2017, 5,400 h",
    manufacturer: "Bomag",
    model: "BW 213 D-5",
    year: 2017,
    hours: 5400,
    serial: "BOM213DEMO000007",
    city: "Ingolstadt",
    zip: "85049",
    condition: "GOOD",
    conditionNotes: "Drum in good condition, scrapers new. Cab glass with small chip.",
    description: "Bomag BW 213 D-5 with Economizer compaction measurement, ROPS cab, air conditioning.",
    saleType: "AUCTION",
    status: "ACTIVE",
    publishedHoursAgo: 30,
    views: 121,
    images: ["bomag-bw213-1", "bomag-bw213-2", "bomag-bw213-3"],
    attrs: {
      operating_weight_kg: 12800,
      engine_manufacturer: "Deutz",
      engine_power_kw: 115,
      drum_width_mm: 2130,
      drum_type: "SMOOTH",
      compaction_system: "Bomag Economizer",
      emission_stage: "STAGE_IV",
    },
  });
  await machine({
    key: "w210",
    seller: muster,
    by: sellerUser,
    category: "cold-milling",
    title: "Wirtgen W 210 cold milling machine — 2016, 7,900 h, 2.0 m drum",
    manufacturer: "Wirtgen",
    model: "W 210",
    year: 2016,
    hours: 7900,
    serial: "WIR210DEMO000008",
    city: "Augsburg",
    zip: "86153",
    condition: "USED",
    conditionNotes: "Milling drum 60 % (picks replaced 2025). Conveyor belt new 2024.",
    description: "Wirtgen W 210 with 2.0 m FCS milling drum, Level Pro leveling, LED lighting, weather canopy.",
    saleType: "AUCTION",
    status: "ACTIVE",
    publishedHoursAgo: 46,
    views: 94,
    images: ["wirtgen-w210-2", "wirtgen-w210-1"],
    attrs: {
      operating_weight_kg: 28900,
      engine_manufacturer: "Caterpillar",
      engine_power_kw: 571,
      milling_width_mm: 2000,
      milling_depth_mm: 330,
      leveling_system: "Wirtgen Level Pro",
      emission_stage: "STAGE_IIIA",
    },
  });
  await machine({
    key: "w200",
    seller: muster,
    by: sellerUser,
    category: "cold-milling",
    title: "Wirtgen W 200i cold milling machine — 2018",
    manufacturer: "Wirtgen",
    model: "W 200i",
    year: 2018,
    hours: 6100,
    serial: "WIR200IDEMO00009",
    city: "Garching bei München",
    zip: "85748",
    condition: "GOOD",
    conditionNotes: "Sold.",
    description: "Wirtgen W 200i, 2.0 m drum, Level Pro Plus.",
    saleType: "AUCTION",
    status: "SOLD",
    publishedHoursAgo: 24 * 40,
    views: 377,
    images: ["wirtgen-w200-1"],
    attrs: { operating_weight_kg: 28600, engine_power_kw: 455, milling_width_mm: 2000 },
  });
  await machine({
    key: "l566",
    seller: muster,
    by: sellerUser,
    category: "wheel-loaders",
    title: "Liebherr L 566 XPower — 2019 (draft)",
    manufacturer: "Liebherr",
    model: "L 566 XPower",
    year: 2019,
    hours: 8200,
    serial: "LHL566DEMO000010",
    city: "Garching bei München",
    zip: "85748",
    condition: "GOOD",
    conditionNotes: "",
    description: "Draft listing — photos and price still to be completed.",
    saleType: "AUCTION",
    status: "DRAFT",
    views: 0,
    images: ["liebherr-l566-1"],
    attrs: { operating_weight_kg: 24500, engine_power_kw: 200, bucket_capacity_m3: 4.5 },
  });
  await machine({
    key: "bw120",
    seller: nordbau,
    by: nordbauUser,
    category: "rollers",
    title: "Bomag BW 120 AD-5 tandem roller — 2019, 1,450 h",
    manufacturer: "Bomag",
    model: "BW 120 AD-5",
    year: 2019,
    hours: 1450,
    serial: "BOM120DEMO000011",
    city: "Bremen",
    zip: "28217",
    condition: "VERY_GOOD",
    conditionNotes: "Like new, always stored indoors.",
    description: "Bomag BW 120 AD-5 tandem roller, 1.2 m drums, ROPS, flashing beacon.",
    saleType: "FIXED_PRICE",
    fixedPrice: "18900.00",
    negotiable: false,
    status: "ACTIVE",
    publishedHoursAgo: 120,
    views: 73,
    images: ["bomag-tandem-1"],
    attrs: { operating_weight_kg: 2700, engine_manufacturer: "Kubota", engine_power_kw: 25, drum_width_mm: 1200, drum_type: "SMOOTH" },
  });
  await machine({
    key: "cat320d",
    seller: nordbau,
    by: nordbauUser,
    category: "crawler-excavators",
    title: "Caterpillar 320D L — 2008, 14,500 h, needs repair",
    manufacturer: "Caterpillar",
    model: "320D L",
    year: 2008,
    hours: 14500,
    serial: "CAT320DDEMO00012",
    city: "Bremen",
    zip: "28217",
    condition: "NEEDS_REPAIR",
    conditionNotes: "Swing gearbox noisy, hydraulic pump leaks. Engine starts and runs. Sold as seen.",
    description: "Older Cat 320D L for workshop or parts. Bucket 1.0 m³ included.",
    saleType: "FIXED_PRICE",
    fixedPrice: "29500.00",
    negotiable: true,
    status: "ACTIVE",
    publishedHoursAgo: 200,
    views: 146,
    images: ["cat-320-2"],
    attrs: { operating_weight_kg: 21000, engine_manufacturer: "Cat", engine_power_kw: 103, bucket_capacity_m3: 1.0, track_condition_pct: 30, undercarriage_condition: "WORN" },
  });
  await machine({
    key: "tb290b",
    seller: nordbau,
    by: nordbauUser,
    category: "compact-excavators",
    title: "Takeuchi TB290-2 — 2022, 1,100 h, tiltrotator",
    manufacturer: "Takeuchi",
    model: "TB290-2",
    year: 2022,
    hours: 1100,
    serial: "TAK2902DEMO00013",
    city: "Hamburg",
    zip: "20457",
    condition: "VERY_GOOD",
    conditionNotes: "No damage.",
    description: "Takeuchi TB290-2 with Engcon EC204 tiltrotator, proportional controls, 4 buckets.",
    saleType: "AUCTION",
    status: "ACTIVE",
    publishedHoursAgo: 4,
    views: 38,
    images: ["takeuchi-tb290-3"],
    attrs: { operating_weight_kg: 9000, engine_manufacturer: "Yanmar", engine_power_kw: 50, bucket_capacity_m3: 0.3, hydraulic_configuration: "Engcon EC204 tiltrotator, proportional", emission_stage: "STAGE_V" },
  });

  /* ── auctions & bids ── */
  await db.execute(sql`alter table bids disable trigger bids_server_time`);
  async function auction(
    key: string,
    a: { start: string; reserve?: string; inc: string; buyNow?: string; startsAt: Date; endsAt: Date; status?: "ACTIVE" | "CLOSED" },
    bidList: { company: typeof gd; user: typeof buyerUser; amount: string; hoursAgo: number }[],
    close?: { outcome: "RESERVE_MET" | "RESERVE_NOT_MET"; decision: "PENDING" | "ACCEPTED" },
  ) {
    const m = machines[key];
    const [row] = await db
      .insert(s.auctions)
      .values({
        machineryId: m.id,
        sellerCompanyId: m.seller,
        startingPrice: a.start,
        reservePrice: a.reserve ?? null,
        minIncrement: a.inc,
        buyNowPrice: a.buyNow ?? null,
        startsAt: a.startsAt,
        endsAt: a.endsAt,
        originalEndsAt: a.endsAt,
        status: a.status ?? "ACTIVE",
        antiSnipeEnabled: DEFAULT_SETTINGS.antiSnipeEnabled,
        antiSnipeWindowSec: DEFAULT_SETTINGS.antiSnipeWindowSec,
        antiSnipeExtensionSec: DEFAULT_SETTINGS.antiSnipeExtensionSec,
        createdAt: a.startsAt,
      })
      .returning();
    let previous: string | null = null;
    let last: typeof s.bids.$inferSelect | null = null;
    for (const b of bidList) {
      const [bid] = await db
        .insert(s.bids)
        .values({
          auctionId: row.id,
          bidderCompanyId: b.company.id,
          bidderUserId: b.user.id,
          amount: b.amount,
          previousPrice: previous,
          idempotencyKey: `seed-${randomBytes(8).toString("hex")}`,
          createdAt: ago(b.hoursAgo),
        })
        .returning();
      previous = b.amount;
      last = bid;
      await db.insert(s.watchedAuctions).values({ userId: b.user.id, auctionId: row.id }).onConflictDoNothing();
    }
    const companiesBidding = new Set(bidList.map((b) => b.company.id));
    await db
      .update(s.auctions)
      .set({
        currentPrice: last?.amount ?? null,
        currentBidId: last?.id ?? null,
        leadingCompanyId: last?.bidderCompanyId ?? null,
        bidCount: bidList.length,
        bidderCount: companiesBidding.size,
        ...(close
          ? { status: "CLOSED", outcome: close.outcome, closedAt: a.endsAt, winningBidId: last?.id ?? null, sellerDecision: close.decision, sellerDecidedAt: close.decision === "PENDING" ? null : ago(24 * 33) }
          : {}),
      })
      .where(sql`id = ${row.id}`);
    return { ...row, lastBid: last };
  }

  const r936 = await auction(
    "r936",
    { start: "45000.00", reserve: "95000.00", inc: "1000.00", buyNow: "139000.00", startsAt: ago(52), endsAt: ahead(24 * 9 + 5) },
    [
      { company: kraemer, user: kraemerUser, amount: "45000.00", hoursAgo: 40 },
      { company: gd, user: buyerUser, amount: "47000.00", hoursAgo: 30 },
      { company: huber, user: buyer2User, amount: "49000.00", hoursAgo: 6 },
    ],
  );
  const cat = await auction(
    "cat320",
    { start: "60000.00", reserve: "70000.00", inc: "500.00", startsAt: ago(140), endsAt: ahead(26) },
    [
      { company: huber, user: buyer2User, amount: "60000.00", hoursAgo: 120 },
      { company: kraemer, user: kraemerUser, amount: "64000.00", hoursAgo: 90 },
      { company: gd, user: buyerUser, amount: "66500.00", hoursAgo: 60 },
      { company: huber, user: buyer2User, amount: "69000.00", hoursAgo: 30 },
      { company: gd, user: buyerUser, amount: "71500.00", hoursAgo: 3 },
    ],
  );
  await auction("tb290", { start: "38000.00", inc: "250.00", buyNow: "52000.00", startsAt: ago(20), endsAt: ahead(24 * 12) }, []);
  await auction(
    "bw213",
    { start: "32000.00", reserve: "40000.00", inc: "500.00", startsAt: ago(30), endsAt: ahead(24 * 4 + 2) },
    [
      { company: kraemer, user: kraemerUser, amount: "32000.00", hoursAgo: 22 },
      { company: huber, user: buyer2User, amount: "33500.00", hoursAgo: 9 },
    ],
  );
  await auction(
    "w210",
    { start: "120000.00", reserve: "150000.00", inc: "2500.00", startsAt: ago(46), endsAt: ahead(24 * 20) },
    [{ company: kraemer, user: kraemerUser, amount: "120000.00", hoursAgo: 18 }],
  );
  await auction("tb290b", { start: "49000.00", inc: "500.00", startsAt: ahead(26), endsAt: ahead(24 * 15) }, []);
  const man = await auction(
    "man",
    { start: "55000.00", reserve: "72000.00", inc: "500.00", startsAt: ago(24 * 8), endsAt: ago(5), status: "ACTIVE" },
    [
      { company: huber, user: buyer2User, amount: "55000.00", hoursAgo: 24 * 6 },
      { company: gd, user: buyerUser, amount: "61000.00", hoursAgo: 24 * 4 },
      { company: huber, user: buyer2User, amount: "68500.00", hoursAgo: 24 * 2 },
      { company: gd, user: buyerUser, amount: "76500.00", hoursAgo: 9 },
    ],
    { outcome: "RESERVE_MET", decision: "PENDING" },
  );
  const w200 = await auction(
    "w200",
    { start: "140000.00", reserve: "170000.00", inc: "2500.00", startsAt: ago(24 * 40), endsAt: ago(24 * 33) },
    [
      { company: huber, user: buyer2User, amount: "140000.00", hoursAgo: 24 * 38 },
      { company: kraemer, user: kraemerUser, amount: "165000.00", hoursAgo: 24 * 35 },
      { company: huber, user: buyer2User, amount: "170000.00", hoursAgo: 24 * 34 },
      { company: kraemer, user: kraemerUser, amount: "176500.00", hoursAgo: 24 * 33 + 1 },
    ],
    { outcome: "RESERVE_MET", decision: "ACCEPTED" },
  );
  await db.execute(sql`alter table bids enable trigger bids_server_time`);

  // Completed sale of the W 200i (sales history).
  await db.insert(s.reservations).values({
    machineryId: machines.w200.id,
    buyerCompanyId: kraemer.id,
    auctionId: w200.id,
    status: "CONVERTED",
    createdAt: ago(24 * 33),
    releasedAt: ago(24 * 26),
  });
  await db.insert(s.transactions).values({
    machineryId: machines.w200.id,
    sellerCompanyId: muster.id,
    buyerCompanyId: kraemer.id,
    source: "AUCTION",
    auctionId: w200.id,
    agreedPrice: "176500.00",
    status: "COMPLETED",
    createdAt: ago(24 * 33),
    completedAt: ago(24 * 26),
  });
  await db.update(s.machinery).set({ soldAt: ago(24 * 26) }).where(sql`id = ${machines.w200.id}`);

  /* ── inspections ── */
  const r936Pdf = makePdf("Prüfbericht / Inspection report — Liebherr R 936 (Demo)", [
    "# Machine",
    "Liebherr R 936 Litronic · Serial WLHZ0936DEMO00001 · 2019 · 6,850 h",
    "# Inspector",
    "Dipl.-Ing. Jonas Bergmann · Ingenieurbüro Bergmann Maschinengutachten (fictitious)",
    "# Findings",
    "Engine: good — no blow-by, oil analysis without findings.",
    "Hydraulics: good — no leaks, pressures within specification.",
    "Undercarriage: approx. 60 % remaining.",
    "Body: small dent on counterweight rear left.",
    "Operating hours: hour meter consistent with LiDAT telematics data.",
    "",
    "DEMO DATA — generated for the GD Auctions university project.",
  ]);
  const [r936PdfFile] = await db
    .insert(s.storedFiles)
    .values(fileRow(r936Pdf, "pruefbericht-r936-demo.pdf", "application/pdf", "INSPECTION_PDF", muster.id, sellerUser.id))
    .returning();
  await inspection(machines.r936.id, {
    source: "INDEPENDENT",
    inspectorName: "Dipl.-Ing. Jonas Bergmann",
    inspectorOrganization: "Ingenieurbüro Bergmann Maschinengutachten (demo)",
    inspectorQualification: "Publicly appointed expert for construction machinery (fictitious demo data)",
    inspectionDate: isoDate(ago(24 * 10)),
    overallRating: "GOOD",
    summary: "Machine in good condition for its age and hours. No safety-relevant defects found.",
    hoursVerified: true,
    pdfFileId: r936PdfFile.id,
    confirmed: true,
    items: {
      GENERAL: ["GOOD", "Well maintained, clean engine compartment."],
      ENGINE: ["GOOD", "Starts immediately, no smoke, oil analysis OK."],
      HYDRAULICS: ["GOOD", "No leaks, all functions smooth."],
      TRANSMISSION: ["GOOD", "Travel drives without noise."],
      UNDERCARRIAGE: ["FAIR", "Approx. 60 % remaining on chains and rollers."],
      TIRES_TRACKS: ["FAIR", "Track pads 600 mm, approx. 60 %."],
      BODY: ["FAIR", "Dent on counterweight, cab without damage."],
      DAMAGE: ["FAIR", "See body."],
      DEFECTS: ["GOOD", "No known defects."],
      MAINTENANCE: ["GOOD", "Full Liebherr service history, last service at 6,500 h."],
      HOURS_EVIDENCE: ["GOOD", "Hour meter matches telematics data."],
    },
  });
  await inspection(machines.cat320.id, {
    source: "SELLER",
    inspectionDate: isoDate(ago(24 * 7)),
    overallRating: "GOOD",
    summary: "Self-assessment by the seller after workshop check.",
    hoursVerified: null,
    items: {
      ENGINE: ["GOOD", null],
      HYDRAULICS: ["GOOD", null],
      UNDERCARRIAGE: ["GOOD", "Approx. 75 %."],
      BODY: ["GOOD", "Minor scratches on boom."],
      DEFECTS: ["GOOD", "None known."],
      MAINTENANCE: ["GOOD", "Cat dealer service history."],
    },
  });
  await inspection(machines.w210.id, {
    source: "INDEPENDENT",
    inspectorName: "Markus Feld",
    inspectorOrganization: "Feld Technik-Gutachten (demo)",
    inspectorQualification: "Certified machinery appraiser (fictitious demo data)",
    inspectionDate: isoDate(ago(24 * 20)),
    overallRating: "FAIR",
    summary: "Machine operational. Wear parts partly due. Not yet confirmed by the platform.",
    hoursVerified: false,
    confirmed: false,
    items: {
      ENGINE: ["GOOD", null],
      HYDRAULICS: ["FAIR", "Slight sweating on drum drive."],
      TRANSMISSION: ["GOOD", null],
      TIRES_TRACKS: ["FAIR", "Track pads approx. 50 %."],
      DEFECTS: ["FAIR", "Water spray nozzles partly blocked."],
      HOURS_EVIDENCE: ["NOT_CHECKED", "No telematics data available."],
    },
  });
  await inspection(machines.man.id, {
    source: "SELLER",
    inspectionDate: isoDate(ago(24 * 9)),
    overallRating: "FAIR",
    summary: "Seller's description of the condition.",
    hoursVerified: null,
    items: { ENGINE: ["GOOD", null], TRANSMISSION: ["GOOD", "Clutch new 2024."], BODY: ["FAIR", "Dents on tipper body."], TIRES_TRACKS: ["FAIR", "Tyres approx. 40 %."] },
  });

  /* ── documents ── */
  async function document(key: string, title: string, docType: string, visibility: string, lines: string[], owner = muster, by = sellerUser) {
    const pdf = makePdf(title, lines);
    const [f] = await db
      .insert(s.storedFiles)
      .values(fileRow(pdf, `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`, "application/pdf", "LISTING_DOCUMENT", owner.id, by.id))
      .returning();
    await db.insert(s.machineryDocuments).values({ machineryId: machines[key].id, fileId: f.id, title, docType, visibility });
  }
  await document("r936", "Technical data sheet R 936", "DATASHEET", "PUBLIC", ["# Liebherr R 936 Litronic", "Operating weight: 36.5 t", "Engine: Liebherr D936, 200 kW", "Max. digging depth: 7.30 m", "Bucket: 2.0 m³", "", "Demo document"]);
  await document("r936", "Service history 2019–2025", "SERVICE_HISTORY", "VERIFIED_COMPANIES", ["# Service history (demo)", "500 h — first service", "2,000 h — major service", "4,000 h — major service, hydraulic oil", "6,500 h — major service, undercarriage check"]);
  await document("r936", "Inspection report (PDF)", "INSPECTION_REPORT", "VERIFIED_COMPANIES", ["See the structured inspection report on the listing.", "Inspector: Ingenieurbüro Bergmann (fictitious demo data)"]);
  await document("cat320", "Cat dealer service records", "SERVICE_HISTORY", "VERIFIED_COMPANIES", ["# Service records (demo)", "250 h, 1,000 h, 2,000 h, 3,000 h, 4,000 h"]);
  await document("w210", "Technical data sheet W 210", "DATASHEET", "PUBLIC", ["# Wirtgen W 210", "Milling width 2,000 mm", "Max. milling depth 330 mm"]);
  await document("man", "Registration certificate part I (copy)", "REGISTRATION", "PRIVATE", ["Private document — visible only to the seller and administrators.", "Demo data"]);
  await document("arocs", "Vacuum body maintenance log", "MAINTENANCE", "VERIFIED_COMPANIES", ["# Maintenance log (demo)", "Pumps serviced 2025"], nordbau, nordbauUser);

  /* ── purchase requests (fixed price) ── */
  await db.insert(s.purchaseRequests).values([
    {
      machineryId: machines.daf.id,
      buyerCompanyId: huber.id,
      sellerCompanyId: muster.id,
      requestedBy: buyer2User.id,
      kind: "BUY_NOW",
      offeredPrice: "62500.00",
      message: "We would pick up the truck in calendar week 51. Is the hydraulic kit included?",
      createdAt: ago(20),
    },
    {
      machineryId: machines.daf.id,
      buyerCompanyId: gd.id,
      sellerCompanyId: muster.id,
      requestedBy: buyerUser.id,
      kind: "OFFER",
      offeredPrice: "59000.00",
      message: "Offer for immediate payment, pick-up by our own driver.",
      createdAt: ago(8),
    },
    {
      machineryId: machines.arocs.id,
      buyerCompanyId: gd.id,
      sellerCompanyId: nordbau.id,
      requestedBy: buyerUser.id,
      kind: "OFFER",
      offeredPrice: "119000.00",
      message: "Interested if the next HU can be done before handover.",
      status: "INFO_REQUESTED",
      sellerNote: "Please confirm the planned pick-up date.",
      respondedAt: ago(30),
      createdAt: ago(50),
    },
  ]);

  /* ── conversations ── */
  async function conversation(key: string, buyer: typeof gd, seller: typeof muster, msgs: [typeof gd, typeof buyerUser, string, number, string?][]) {
    const [c] = await db
      .insert(s.conversations)
      .values({ machineryId: machines[key].id, buyerCompanyId: buyer.id, sellerCompanyId: seller.id, lastMessageAt: ago(msgs[msgs.length - 1][3]), createdAt: ago(msgs[0][3]) })
      .returning();
    for (const [from, by, body, hoursAgo, topic] of msgs) {
      await db.insert(s.messages).values({
        conversationId: c.id,
        machineryId: machines[key].id,
        senderCompanyId: from.id,
        senderUserId: by.id,
        recipientCompanyId: from.id === buyer.id ? seller.id : buyer.id,
        kind: topic ? "QUESTION" : "MESSAGE",
        topic: topic ?? null,
        body,
        readAt: hoursAgo > 3 ? ago(hoursAgo - 1) : null,
        createdAt: ago(hoursAgo),
      });
    }
    return c;
  }
  await conversation("r936", gd, muster, [
    [gd, buyerUser, "Good afternoon, could you send photos of the undercarriage and tell us when the rollers were last replaced?", 28, "CONDITION"],
    [muster, sellerUser, "Hello, the rollers are original; chains approx. 60 %. We will add undercarriage photos to the listing today. A viewing in Garching is possible Mon–Fri.", 26],
    [gd, buyerUser, "Thank you. Is the 2.2 m ditch cleaning bucket included in the auction?", 2, "GENERAL"],
  ]);
  await conversation("daf", huber, muster, [
    [huber, buyer2User, "Is the hydraulic kit suitable for a tipper trailer?", 22, "GENERAL"],
    [muster, sellerUser, "Yes, two-line hydraulic kit with 120 l tank.", 21],
  ]);

  /* ── buyer tools ── */
  await db.insert(s.favorites).values([
    { userId: buyerUser.id, machineryId: machines.arocs.id },
    { userId: buyerUser.id, machineryId: machines.w210.id },
    { userId: buyerUser.id, machineryId: machines.tb290.id },
  ]);
  await db.insert(s.watchedAuctions).values({ userId: buyerUser.id, auctionId: (await auctionId("bw213")) }).onConflictDoNothing();
  for (const [i, key] of ["r936", "cat320", "arocs", "w210", "daf"].entries()) {
    await db.insert(s.recentlyViewed).values({ userId: buyerUser.id, machineryId: machines[key].id, viewedAt: ago(i * 3 + 1) });
  }
  await db.insert(s.savedSearches).values([
    { userId: buyerUser.id, name: "Liebherr crawler excavators", filters: { category: "crawler-excavators", manufacturer: "Liebherr" }, notify: true, createdAt: ago(24 * 20) },
    { userId: buyerUser.id, name: "Trucks up to € 80,000", filters: { category: "tipper-trucks", priceMax: 80000 }, notify: true, createdAt: ago(24 * 12) },
  ]);

  /* ── notifications (demo history) ── */
  const n = (userId: string, type: (typeof s.NOTIFICATION_TYPES)[number], params: Record<string, string | number>, link: string, hoursAgo: number, read = false) =>
    db.insert(s.notifications).values({ userId, type, params, link, dedupeKey: `seed:${type}:${randomBytes(6).toString("hex")}`, createdAt: ago(hoursAgo), readAt: read ? ago(hoursAgo - 0.5) : null });
  await n(buyerUser.id, "OUTBID", { machine: machines.r936.title, amountCents: 4_900_000 }, `/machines/${machines.r936.id}`, 6);
  await n(buyerUser.id, "AUCTION_WON", { machine: machines.man.title, amountCents: 7_650_000, outcome: "RESERVE_MET" }, `/machines/${machines.man.id}`, 5);
  await n(buyerUser.id, "PURCHASE_REQUEST_INFO", { machine: machines.arocs.title, amountCents: 11_900_000, note: "Please confirm the planned pick-up date." }, "/buyer/purchases", 30, true);
  await n(buyerUser.id, "NEW_MESSAGE", { company: muster.legalName, machine: machines.r936.title, preview: "Hello, the rollers are original; chains approx. 60 %…" }, "/messages", 26, true);
  await n(buyerUser.id, "SAVED_SEARCH_MATCH", { search: "Liebherr crawler excavators", machine: machines.r936.title }, `/machines/${machines.r936.id}`, 52, true);
  await n(buyerUser.id, "VERIFICATION_APPROVED", {}, "/verification", 24 * 90, true);
  await n(sellerUser.id, "NEW_BID", { machine: machines.r936.title, amountCents: 4_900_000, company: huber.legalName }, `/seller/listings/${machines.r936.id}`, 6);
  await n(sellerUser.id, "NEW_BID", { machine: machines.cat320.title, amountCents: 7_150_000, company: gd.legalName }, `/seller/listings/${machines.cat320.id}`, 3);
  await n(sellerUser.id, "RESERVE_REACHED", { machine: machines.cat320.title }, `/seller/listings/${machines.cat320.id}`, 3);
  await n(sellerUser.id, "AUCTION_COMPLETED", { machine: machines.man.title, amountCents: 7_650_000, outcome: "RESERVE_MET" }, `/seller/listings/${machines.man.id}`, 5);
  await n(sellerUser.id, "PURCHASE_REQUEST_RECEIVED", { machine: machines.daf.title, amountCents: 5_900_000, company: gd.legalName }, `/seller/listings/${machines.daf.id}`, 8);
  await n(sellerUser.id, "PURCHASE_REQUEST_RECEIVED", { machine: machines.daf.title, amountCents: 6_250_000, company: huber.legalName }, `/seller/listings/${machines.daf.id}`, 20, true);
  await n(sellerUser.id, "NEW_MESSAGE", { company: gd.legalName, machine: machines.r936.title, preview: "Is the 2.2 m ditch cleaning bucket included in the auction?" }, "/messages", 2);
  await n(buyer2User.id, "OUTBID", { machine: machines.cat320.title, amountCents: 7_150_000 }, `/machines/${machines.cat320.id}`, 3);
  await n(buyer2User.id, "OUTBID", { machine: machines.man.title, amountCents: 7_650_000 }, `/machines/${machines.man.id}`, 9, true);

  /* ── audit trail ── */
  await db.insert(s.auditLogs).values({ action: "seed.completed", entityType: "system", metadata: { listings: Object.keys(machines).length, auctions: 8 } });

  void r936;
  void cat;
  void man;
  console.log(`Seed complete: ${Object.keys(machines).length} listings, 8 auctions, 6 companies, ${demoUsers.length} demo users${adminId ? " + admin" : ""}.`);
  await pool.end();

  async function auctionId(key: string) {
    const r = await db.execute<{ id: string }>(sql`select id from auctions where machinery_id = ${machines[key].id} limit 1`);
    return r.rows[0].id;
  }
  async function inspection(
    machineryId: string,
    i: {
      source: "SELLER" | "INDEPENDENT";
      inspectorName?: string;
      inspectorOrganization?: string;
      inspectorQualification?: string;
      inspectionDate: string;
      overallRating: string;
      summary: string;
      hoursVerified: boolean | null;
      pdfFileId?: string;
      confirmed?: boolean;
      items: Partial<Record<(typeof s.INSPECTION_SECTIONS)[number], [string, string | null]>>;
    },
  ) {
    const [row] = await db
      .insert(s.inspections)
      .values({
        machineryId,
        source: i.source,
        inspectorName: i.inspectorName ?? null,
        inspectorOrganization: i.inspectorOrganization ?? null,
        inspectorQualification: i.inspectorQualification ?? null,
        inspectionDate: i.inspectionDate,
        overallRating: i.overallRating,
        summary: i.summary,
        hoursVerified: i.hoursVerified,
        pdfFileId: i.pdfFileId ?? null,
        platformConfirmedAt: i.confirmed ? ago(24 * 8) : null,
        platformConfirmedBy: i.confirmed ? adminId : null,
      })
      .returning();
    for (const [section, [rating, notes]] of Object.entries(i.items)) {
      await db.insert(s.inspectionItems).values({ inspectionId: row.id, section, rating, notes });
    }
  }
}

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

function fileRow(data: Buffer, name: string, mime: string, purpose: (typeof s.FILE_PURPOSES)[number], companyId: string, userId: string) {
  return {
    ownerCompanyId: companyId,
    uploadedBy: userId,
    purpose,
    storage: "DATABASE" as const,
    data,
    mimeType: mime,
    sizeBytes: data.length,
    originalName: name,
    sha256: createHash("sha256").update(data).digest("hex"),
  };
}

main().catch(async (error) => {
  console.error(error);
  await pool.end().catch(() => undefined);
  process.exit(1);
});
