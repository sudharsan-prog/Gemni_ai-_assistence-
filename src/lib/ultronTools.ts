import { scanSnippetForSafety } from "./privacy";

export interface UltronUtilityResult {
  title: string;
  category: string;
  spokenSummary: string;
  highlights: string[];
}

type UnitDef = {
  group: "length" | "mass" | "area" | "data" | "indian_number";
  factor: number; // relative to base unit in group
  label: string;
};

const UNIT_MAP: Record<string, UnitDef> = {
  // Length (base: meter)
  m: { group: "length", factor: 1, label: "meters" },
  meter: { group: "length", factor: 1, label: "meters" },
  meters: { group: "length", factor: 1, label: "meters" },
  km: { group: "length", factor: 1000, label: "km" },
  kilometer: { group: "length", factor: 1000, label: "km" },
  kilometers: { group: "length", factor: 1000, label: "km" },
  cm: { group: "length", factor: 0.01, label: "cm" },
  mm: { group: "length", factor: 0.001, label: "mm" },
  mi: { group: "length", factor: 1609.344, label: "miles" },
  mile: { group: "length", factor: 1609.344, label: "miles" },
  miles: { group: "length", factor: 1609.344, label: "miles" },
  ft: { group: "length", factor: 0.3048, label: "feet" },
  foot: { group: "length", factor: 0.3048, label: "feet" },
  feet: { group: "length", factor: 0.3048, label: "feet" },
  in: { group: "length", factor: 0.0254, label: "inches" },
  inch: { group: "length", factor: 0.0254, label: "inches" },
  inches: { group: "length", factor: 0.0254, label: "inches" },

  // Mass (base: kilogram)
  kg: { group: "mass", factor: 1, label: "kg" },
  kilogram: { group: "mass", factor: 1, label: "kg" },
  kilograms: { group: "mass", factor: 1, label: "kg" },
  g: { group: "mass", factor: 0.001, label: "grams" },
  gram: { group: "mass", factor: 0.001, label: "grams" },
  grams: { group: "mass", factor: 0.001, label: "grams" },
  lb: { group: "mass", factor: 0.45359237, label: "pounds" },
  lbs: { group: "mass", factor: 0.45359237, label: "pounds" },
  pound: { group: "mass", factor: 0.45359237, label: "pounds" },
  pounds: { group: "mass", factor: 0.45359237, label: "pounds" },
  oz: { group: "mass", factor: 0.02834952, label: "ounces" },
  ounce: { group: "mass", factor: 0.02834952, label: "ounces" },
  ounces: { group: "mass", factor: 0.02834952, label: "ounces" },

  // Area (base: sq ft — very handy for TN land patta/cent/ground conversions)
  sqft: { group: "area", factor: 1, label: "sq ft" },
  sqm: { group: "area", factor: 10.7639104, label: "sq meters" },
  cent: { group: "area", factor: 435.6, label: "cents" },
  cents: { group: "area", factor: 435.6, label: "cents" },
  ground: { group: "area", factor: 2400, label: "grounds" },
  grounds: { group: "area", factor: 2400, label: "grounds" },
  acre: { group: "area", factor: 43560, label: "acres" },
  acres: { group: "area", factor: 43560, label: "acres" },
  hectare: { group: "area", factor: 107639.104, label: "hectares" },
  hectares: { group: "area", factor: 107639.104, label: "hectares" },

  // Digital storage (base: MB)
  kb: { group: "data", factor: 1 / 1024, label: "KB" },
  mb: { group: "data", factor: 1, label: "MB" },
  gb: { group: "data", factor: 1024, label: "GB" },
  tb: { group: "data", factor: 1024 * 1024, label: "TB" },

  // Number scales (base: 1)
  thousand: { group: "indian_number", factor: 1_000, label: "thousand" },
  thousands: { group: "indian_number", factor: 1_000, label: "thousand" },
  lakh: { group: "indian_number", factor: 100_000, label: "lakh" },
  lakhs: { group: "indian_number", factor: 100_000, label: "lakh" },
  crore: { group: "indian_number", factor: 10_000_000, label: "crore" },
  crores: { group: "indian_number", factor: 10_000_000, label: "crore" },
  million: { group: "indian_number", factor: 1_000_000, label: "million" },
  millions: { group: "indian_number", factor: 1_000_000, label: "million" },
  billion: { group: "indian_number", factor: 1_000_000_000, label: "billion" },
};

function normalizeTempUnit(raw: string): "c" | "f" | "k" | null {
  const u = raw.toLowerCase();
  if (u === "c" || u === "celsius" || u === "centigrade") return "c";
  if (u === "f" || u === "fahrenheit") return "f";
  if (u === "k" || u === "kelvin") return "k";
  return null;
}

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (Math.abs(n) >= 1000) {
    return Number(n.toFixed(4)).toLocaleString("en-IN", { maximumFractionDigits: 4 });
  }
  return Number(n.toFixed(4)).toString();
}

export function convertUnitsLocally(raw: string): { resultText: string; detail: string } | null {
  const cleaned = raw
    .trim()
    .replace(/[?.!]+$/g, "")
    .replace(/\bsq\.?\s*(ft|feet)\b/gi, "sqft")
    .replace(/\bsq\.?\s*(m|meter|meters)\b/gi, "sqm");

  let value = NaN;
  let fromRaw = "";
  let toRaw = "";

  const directMatch = cleaned.match(
    /^(?:please\s+)?(?:convert|calculate|what(?:'s| is))\s+(-?\d+(?:\.\d+)?)\s*([a-z]+)\s+(?:to|in|into)\s+([a-z]+)$/i
  ) || cleaned.match(/^(-?\d+(?:\.\d+)?)\s*([a-z]+)\s+(?:to|in|into)\s+([a-z]+)$/i);

  if (directMatch) {
    value = Number(directMatch[1]);
    fromRaw = directMatch[2].toLowerCase();
    toRaw = directMatch[3].toLowerCase();
  } else {
    const howManyMatch = cleaned.match(
      /^how many\s+([a-z]+)\s+(?:are\s+)?(?:in|per|equal(?:s)?)\s+(-?\d+(?:\.\d+)?)\s*([a-z]+)$/i
    );
    if (howManyMatch) {
      toRaw = howManyMatch[1].toLowerCase();
      value = Number(howManyMatch[2]);
      fromRaw = howManyMatch[3].toLowerCase();
    }
  }

  if (!Number.isFinite(value) || !fromRaw || !toRaw) return null;

  const fromTemp = normalizeTempUnit(fromRaw);
  const toTemp = normalizeTempUnit(toRaw);
  if (fromTemp && toTemp) {
    let celsius = value;
    if (fromTemp === "f") celsius = ((value - 32) * 5) / 9;
    else if (fromTemp === "k") celsius = value - 273.15;

    let out = celsius;
    if (toTemp === "f") out = (celsius * 9) / 5 + 32;
    else if (toTemp === "k") out = celsius + 273.15;

    const unitNames = { c: "°C", f: "°F", k: "K" };
    const formatted = formatNumber(out);
    return {
      resultText: `${value} ${unitNames[fromTemp]} equals ${formatted} ${unitNames[toTemp]}.`,
      detail: `${value} ${unitNames[fromTemp]} = ${formatted} ${unitNames[toTemp]}`,
    };
  }

  const fromDef = UNIT_MAP[fromRaw];
  const toDef = UNIT_MAP[toRaw];
  if (!fromDef || !toDef || fromDef.group !== toDef.group) {
    return null;
  }

  const out = (value * fromDef.factor) / toDef.factor;
  const formatted = formatNumber(out);
  return {
    resultText: `${value} ${fromDef.label} equals ${formatted} ${toDef.label}.`,
    detail: `${value} ${fromDef.label} = ${formatted} ${toDef.label}`,
  };
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export function decodeBase64Utf8(encoded: string): string {
  const binary = atob(encoded.trim());
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Handles zero-quota OpenUltron-inspired utility voice/text commands locally in browser.
 */
export async function tryRunLocalUltronUtility(
  rawText: string
): Promise<UltronUtilityResult | null> {
  const text = rawText.trim();
  if (!text) return null;

  // 1. Offline Unit Converter (including TN land cent/ground/acre/sqft)
  const unitResult = convertUnitsLocally(text);
  if (unitResult) {
    return {
      title: "Unit Conversion (Offline)",
      category: "OpenUltron Local Utility",
      spokenSummary: unitResult.resultText,
      highlights: [unitResult.detail, "Computed locally with zero API usage."],
    };
  }

  // 2. Base64 encode / decode
  const b64EncodeMatch = text.match(/^(?:base64\s+encode|encode\s+base64)\s+(.+)$/is);
  if (b64EncodeMatch) {
    const payload = b64EncodeMatch[1].trim();
    const encoded = encodeBase64Utf8(payload);
    return {
      title: "Base64 Encoded",
      category: "OpenUltron Local Utility",
      spokenSummary: "Encoded your text to Base64 and displayed it on screen.",
      highlights: [`Input: ${payload.slice(0, 120)}`, `Base64: ${encoded}`],
    };
  }

  const b64DecodeMatch = text.match(/^(?:base64\s+decode|decode\s+base64)\s+(.+)$/is);
  if (b64DecodeMatch) {
    try {
      const decoded = decodeBase64Utf8(b64DecodeMatch[1]);
      return {
        title: "Base64 Decoded",
        category: "OpenUltron Local Utility",
        spokenSummary: `Decoded Base64 text: ${decoded.slice(0, 120)}`,
        highlights: [`Decoded: ${decoded}`],
      };
    } catch {
      return {
        title: "Base64 Decode Error",
        category: "OpenUltron Local Utility",
        spokenSummary: "That does not look like valid Base64 text.",
        highlights: ["Please check for missing padding or invalid characters."],
      };
    }
  }

  // 3. SHA-256 Hash
  const shaMatch = text.match(/^(?:sha256|sha-256)(?:\s+hash)?\s+(.+)$/is);
  if (shaMatch && typeof crypto !== "undefined" && crypto.subtle) {
    const payload = shaMatch[1].trim();
    const digest = await sha256Hex(payload);
    return {
      title: "SHA-256 Digest",
      category: "OpenUltron Local Utility",
      spokenSummary: "Generated the SHA-256 digest locally and placed it on your screen.",
      highlights: [`Input: ${payload.slice(0, 80)}`, `SHA-256: ${digest}`],
    };
  }

  // 4. Word & character stats
  const countMatch = text.match(/^(?:word\s+count|count\s+words(?:\s+in)?)\s+(.+)$/is);
  if (countMatch) {
    const sample = countMatch[1].trim();
    const words = sample.split(/\s+/).filter(Boolean).length;
    const chars = sample.length;
    const charsNoSpaces = sample.replace(/\s+/g, "").length;
    return {
      title: "Text Statistics",
      category: "OpenUltron Local Utility",
      spokenSummary: `That text has ${words} ${words === 1 ? "word" : "words"} and ${chars} characters.`,
      highlights: [
        `Words: ${words}`,
        `Characters: ${chars} (${charsNoSpaces} without spaces)`,
      ],
    };
  }

  // 5. JSON Formatter / Validator
  const jsonMatch = text.match(/^(?:format|validate|check)\s+json\s+([\s\S]+)$/i);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[1].trim());
      const pretty = JSON.stringify(parsed, null, 2);
      const keyCount =
        parsed && typeof parsed === "object"
          ? Array.isArray(parsed)
            ? `${parsed.length} array items`
            : `${Object.keys(parsed).length} top-level keys`
          : typeof parsed;
      return {
        title: "Valid JSON",
        category: "OpenUltron Local Utility",
        spokenSummary: `Your JSON is valid with ${keyCount}.`,
        highlights: [pretty.slice(0, 600)],
      };
    } catch (err) {
      return {
        title: "Invalid JSON",
        category: "OpenUltron Local Utility",
        spokenSummary: "That JSON has a syntax error.",
        highlights: [err instanceof Error ? err.message : "Unable to parse JSON."],
      };
    }
  }

  // 6. Local Security / Secret / Link Check
  const scanMatch = text.match(
    /^(?:security\s+(?:check|scan)|scan\s+(?:for\s+)?secrets|check\s+(?:link|code|script)\s+safety)\s+([\s\S]+)$/i
  );
  if (scanMatch) {
    const report = scanSnippetForSafety(scanMatch[1]);
    return {
      title: `Local Safety Check · ${report.riskLevel} Risk`,
      category: "OpenUltron Security Shield",
      spokenSummary: report.summary,
      highlights:
        report.findings.length > 0
          ? report.findings.map((f) => `[${f.severity.toUpperCase()}] ${f.label}: ${f.detail}`)
          : [report.summary],
    };
  }

  return null;
}
