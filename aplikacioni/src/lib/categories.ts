import type { AttributeDefinition } from "@/lib/db/schema";

/**
 * Machine categories and their category-specific technical attributes.
 * New categories only need a new entry here (or a row in machinery_categories) —
 * attribute values are stored generically in machinery_attributes.
 */
const n = (key: string, labelEn: string, labelDe: string, unit?: string, highlight = false): AttributeDefinition => ({
  key,
  labelEn,
  labelDe,
  type: "number",
  unit,
  highlight,
});
const tx = (key: string, labelEn: string, labelDe: string): AttributeDefinition => ({ key, labelEn, labelDe, type: "text" });
const sel = (
  key: string,
  labelEn: string,
  labelDe: string,
  options: [string, string, string][],
): AttributeDefinition => ({
  key,
  labelEn,
  labelDe,
  type: "select",
  options: options.map(([value, en, de]) => ({ value, labelEn: en, labelDe: de })),
});

const WEIGHT = n("operating_weight_kg", "Operating weight", "Einsatzgewicht", "kg", true);
const POWER = n("engine_power_kw", "Engine power", "Motorleistung", "kW", true);
const ENGINE_MAKE = tx("engine_manufacturer", "Engine manufacturer", "Motorhersteller");
const EMISSION = sel("emission_stage", "Emission stage", "Abgasstufe", [
  ["STAGE_IIIA", "Stage IIIA", "Stufe IIIA"],
  ["STAGE_IIIB", "Stage IIIB", "Stufe IIIB"],
  ["STAGE_IV", "Stage IV", "Stufe IV"],
  ["STAGE_V", "Stage V", "Stufe V"],
]);
const CONDITION_3: [string, string, string][] = [
  ["GOOD", "Good", "Gut"],
  ["FAIR", "Fair", "Befriedigend"],
  ["WORN", "Worn", "Verschlissen"],
];

const EXCAVATOR_ATTRS: AttributeDefinition[] = [
  WEIGHT,
  ENGINE_MAKE,
  POWER,
  n("bucket_capacity_m3", "Bucket capacity", "Löffelinhalt", "m³"),
  n("max_digging_depth_m", "Max. digging depth", "Max. Grabtiefe", "m"),
  n("track_condition_pct", "Track condition", "Zustand Ketten", "%"),
  sel("undercarriage_condition", "Undercarriage condition", "Zustand Unterwagen", CONDITION_3),
  tx("hydraulic_configuration", "Hydraulic configuration", "Hydraulikausstattung"),
  tx("quick_coupler", "Quick coupler", "Schnellwechsler"),
  EMISSION,
];

const TRUCK_ATTRS: AttributeDefinition[] = [
  POWER,
  sel("euro_standard", "Euro emission standard", "Euro-Abgasnorm", [
    ["EURO_3", "Euro 3", "Euro 3"],
    ["EURO_4", "Euro 4", "Euro 4"],
    ["EURO_5", "Euro 5", "Euro 5"],
    ["EURO_6", "Euro 6", "Euro 6"],
  ]),
  sel("transmission", "Transmission", "Getriebe", [
    ["MANUAL", "Manual", "Schaltgetriebe"],
    ["AUTOMATED", "Automated manual", "Automatisiertes Schaltgetriebe"],
    ["AUTOMATIC", "Automatic", "Automatik"],
  ]),
  sel("axle_configuration", "Axle configuration", "Achskonfiguration", [
    ["4x2", "4x2", "4x2"],
    ["4x4", "4x4", "4x4"],
    ["6x2", "6x2", "6x2"],
    ["6x4", "6x4", "6x4"],
    ["6x6", "6x6", "6x6"],
    ["8x4", "8x4", "8x4"],
    ["8x8", "8x8", "8x8"],
  ]),
  n("gross_vehicle_weight_kg", "Gross vehicle weight", "Zulässiges Gesamtgewicht", "kg", true),
  tx("body_type", "Body type", "Aufbau"),
  tx("first_registration", "First registration", "Erstzulassung"),
];

export const CATEGORY_DEFINITIONS: {
  slug: string;
  nameEn: string;
  nameDe: string;
  usageUnit: "HOURS" | "KILOMETERS";
  attributeSchema: AttributeDefinition[];
}[] = [
  { slug: "crawler-excavators", nameEn: "Crawler excavators", nameDe: "Kettenbagger", usageUnit: "HOURS", attributeSchema: EXCAVATOR_ATTRS },
  { slug: "compact-excavators", nameEn: "Compact excavators", nameDe: "Kompaktbagger", usageUnit: "HOURS", attributeSchema: EXCAVATOR_ATTRS },
  {
    slug: "wheel-loaders",
    nameEn: "Wheel loaders",
    nameDe: "Radlader",
    usageUnit: "HOURS",
    attributeSchema: [
      WEIGHT,
      ENGINE_MAKE,
      POWER,
      n("bucket_capacity_m3", "Bucket capacity", "Schaufelinhalt", "m³"),
      n("tipping_load_kg", "Tipping load", "Kipplast", "kg"),
      tx("tire_size", "Tyre size", "Reifengröße"),
      n("tire_condition_pct", "Tyre condition", "Zustand Reifen", "%"),
      EMISSION,
    ],
  },
  { slug: "tipper-trucks", nameEn: "Tipper & construction trucks", nameDe: "Kipper & Baustellen-Lkw", usageUnit: "KILOMETERS", attributeSchema: TRUCK_ATTRS },
  { slug: "tractor-units", nameEn: "Tractor units", nameDe: "Sattelzugmaschinen", usageUnit: "KILOMETERS", attributeSchema: TRUCK_ATTRS },
  {
    slug: "rollers",
    nameEn: "Road rollers & compactors",
    nameDe: "Walzen & Verdichter",
    usageUnit: "HOURS",
    attributeSchema: [
      WEIGHT,
      ENGINE_MAKE,
      POWER,
      n("drum_width_mm", "Drum width", "Bandagenbreite", "mm"),
      sel("drum_type", "Drum type", "Bandagentyp", [
        ["SMOOTH", "Smooth drum", "Glattmantel"],
        ["PADFOOT", "Padfoot drum", "Stampffuß"],
        ["PNEUMATIC", "Pneumatic tyres", "Gummiradwalze"],
      ]),
      tx("compaction_system", "Compaction system", "Verdichtungssystem"),
      EMISSION,
    ],
  },
  {
    slug: "cold-milling",
    nameEn: "Cold milling machines",
    nameDe: "Kaltfräsen",
    usageUnit: "HOURS",
    attributeSchema: [
      WEIGHT,
      ENGINE_MAKE,
      POWER,
      n("milling_width_mm", "Milling width", "Fräsbreite", "mm"),
      n("milling_depth_mm", "Max. milling depth", "Max. Frästiefe", "mm"),
      tx("leveling_system", "Leveling system", "Nivelliersystem"),
      EMISSION,
    ],
  },
  {
    slug: "other",
    nameEn: "Other machinery",
    nameDe: "Sonstige Maschinen",
    usageUnit: "HOURS",
    attributeSchema: [WEIGHT, ENGINE_MAKE, POWER, EMISSION],
  },
];
