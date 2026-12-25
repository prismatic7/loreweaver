#!/usr/bin/env node
/**
 * Theme contrast audit for Loreweaver — "The Tactile Ledger".
 *
 * Parses the light (`:root`) and dark (`[data-theme="dark"]`) token blocks from
 * src/index.css, resolves simple `var()` aliases, converts `oklch()` to sRGB,
 * and checks WCAG 2.x contrast for the core text/icon pairs. Exits non-zero on
 * any failure so it can gate CI alongside .audit-design.sh.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const cssPath = resolve(here, "..", "src", "index.css");
const css = readFileSync(cssPath, "utf8");

/** Extract the declarations of a selector's block via brace matching. */
function extractBlock(source, selector) {
  const start = source.indexOf(selector);
  if (start === -1) throw new Error(`selector not found: ${selector}`);
  const open = source.indexOf("{", start);
  let depth = 0;
  let end = open;
  for (let i = open; i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}") {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  return source.slice(open + 1, end);
}

function parseDecls(block) {
  const map = {};
  const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let m;
  while ((m = re.exec(block))) map[m[1]] = m[2].trim();
  return map;
}

function resolveToken(decls, name, depth = 0) {
  if (depth > 8) throw new Error(`var() cycle at ${name}`);
  const raw = decls[name];
  if (raw === undefined) throw new Error(`token not found: ${name}`);
  const alias = raw.match(/^var\((--[a-z0-9-]+)\)$/i);
  if (alias) return resolveToken(decls, alias[1], depth + 1);
  return raw;
}

/** oklch(L% C H) -> linear sRGB components in 0..1, clamped. */
function oklchToLinearSrgb(value) {
  const m = value.match(
    /oklch\(\s*([\d.]+)%\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*[\d.]+)?\s*\)/i,
  );
  if (!m) throw new Error(`unsupported colour: ${value}`);
  const L = parseFloat(m[1]) / 100;
  const C = parseFloat(m[2]);
  const H = (parseFloat(m[3]) * Math.PI) / 180;
  const a = C * Math.cos(H);
  const b = C * Math.sin(H);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m2 = m_ ** 3;
  const s = s_ ** 3;

  const r = 4.0767416621 * l - 3.3077115913 * m2 + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m2 - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m2 + 1.707614701 * s;

  const clamp = (x) => Math.min(1, Math.max(0, x));
  return [clamp(r), clamp(g), clamp(bl)];
}

function relativeLuminance(value) {
  const [r, g, b] = oklchToLinearSrgb(value);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(fg, bg) {
  const a = relativeLuminance(fg);
  const b = relativeLuminance(bg);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

const CHECKS = [
  { label: "body text (fg / bg)", fg: "--fg", bg: "--bg", min: 7 },
  { label: "secondary text (muted / bg)", fg: "--muted", bg: "--bg", min: 4 },
  { label: "accent text (accent / bg)", fg: "--accent", bg: "--bg", min: 4.5 },
  {
    label: "labels on accent (on-accent / accent-fill)",
    fg: "--on-accent",
    bg: "--accent-fill",
    min: 4.5,
  },
  {
    label: "labels on danger (on-accent / danger)",
    fg: "--on-accent",
    bg: "--danger",
    min: 4.5,
  },
  { label: "success icon (success / bg)", fg: "--success", bg: "--bg", min: 3 },
  { label: "warn icon (warn / bg)", fg: "--warn", bg: "--bg", min: 3 },
  { label: "danger icon (danger / bg)", fg: "--danger", bg: "--bg", min: 3 },
];

const themes = [
  { name: "light", selector: ":root" },
  { name: "dark", selector: '[data-theme="dark"]' },
];

let failures = 0;
let total = 0;

for (const theme of themes) {
  const decls = parseDecls(extractBlock(css, theme.selector));
  console.log(`\n=== ${theme.name} theme ===`);
  for (const check of CHECKS) {
    total++;
    const fg = resolveToken(decls, check.fg);
    const bg = resolveToken(decls, check.bg);
    const ratio = contrast(fg, bg);
    const ok = ratio >= check.min;
    if (!ok) failures++;
    const status = ok ? "PASS" : "FAIL";
    console.log(
      `  ${status}  ${check.label}: ${ratio.toFixed(2)}:1 (min ${check.min})`,
    );
  }
}

console.log(
  `\n${total - failures}/${total} contrast checks passed` +
    (failures ? ` — ${failures} failed` : ""),
);
process.exit(failures ? 1 : 0);
