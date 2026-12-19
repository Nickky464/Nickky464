import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as simpleIcons from "simple-icons";
import subsetFont from "subset-font";

const profileDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.dirname(profileDir);
const config = JSON.parse(await fs.readFile(path.join(profileDir, "config.json"), "utf8"));
const cardsDir = path.join(profileDir, "cards");
const fontPath = path.join(profileDir, "assets", "JetBrainsMono[wght].ttf");
const fontBuffer = await fs.readFile(fontPath);

if (!config.username || !config.name || config.name.length > 8) {
  throw new Error("profile/config.json must include a GitHub username and a name of at most 8 characters.");
}
if (!Array.isArray(config.projects) || config.projects.length !== 4) {
  throw new Error("profile/config.json must define exactly four projects.");
}
if (!Array.isArray(config.stack) || config.stack.length > 16) {
  throw new Error("profile/config.json stack must contain at most 16 tools.");
}

const palettes = {
  light: {
    bg: "#FBF3EC",
    border: "#EAD3CC",
    text: "#1E0B0C",
    muted: "#7A5E5A",
    empty: "#F1E2DD",
    shades: ["#F7C6BF", "#F08A80", "#E1141A", "#9A0B10"],
    avatarShades: ["#650A10", "#8B0B12", "#B61017", "#E1141A", "#EE514B", "#F08A80", "#F7C6BF"]
  },
  dark: {
    bg: "#140A0B",
    border: "#2E1A1C",
    text: "#FBF3EC",
    muted: "#A98F8B",
    empty: "#24100F",
    shades: ["#5A0D12", "#9A1218", "#E1141A", "#FF5A5E"],
    avatarShades: ["#51090D", "#720C11", "#9A1218", "#C8171E", "#E1141A", "#FF4149", "#FF777B"]
  }
};

const knownIcons = Object.values(simpleIcons)
  .filter(icon => icon && typeof icon === "object" && typeof icon.path === "string")
  .reduce((icons, icon) => icons.set(icon.slug, icon), new Map());
const iconSlugs = {
  "Vue 3": "vuedotjs",
  Vite: "vite",
  "C++": "cplusplus",
  Arduino: "arduino",
  "Node.js": "nodedotjs",
  JavaScript: "javascript",
  HTML: "html5",
  CSS: "css",
  Git: "git",
  "GitHub Actions": "githubactions",
  GitHub: "github"
};
const text = value => String(value ?? "");
const esc = value => text(value).replace(/[&<>"']/g, character => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;"
})[character]);
const rect = (x, y, width, height, fill, radius = 2, extra = "") =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}" ${extra}/>`;
const textNode = (x, y, value, fill, size = 14, extra = "") =>
  `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" ${extra}>${esc(value)}</text>`;

function iconMarkup(name, x, y, size, color) {
  const icon = knownIcons.get(iconSlugs[name] ?? name.toLowerCase());
  if (icon) {
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path fill="${color}" d="${icon.path}"/></svg>`;
  }

  const paths = {
    Blynk: "M5 7h4v4H5zM15 13h4v4h-4zM9 9h6v2H9zM8 11v4h7v2H6v-6z"
  };
  const pathData = paths[name];
  if (!pathData) return "";
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="${pathData}"/></svg>`;
}

function hashMessage(message) {
  return crypto.createHash("sha1").update(message).digest("hex").slice(0, 7);
}

function createSampleData() {
  const start = new Date("2025-12-15T00:00:00Z");
  const days = Array.from({ length: 371 }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + index);
    const inLongRun = index >= 145 && index < 166;
    const inCurrentRun = index >= 368;
    const contributionCount = inLongRun || inCurrentRun ? 1 + (index % 4) : (index * 7 + Math.floor(index / 9)) % 6 === 0 ? 0 : (index * 13 + 3) % 8;
    return { date: date.toISOString().slice(0, 10), contributionCount };
  });
  const contributions = summarizeDays(days);
  return {
    sample: true,
    stats: { commits: 482, pullRequests: 21, issues: 9, stars: 64, repos: 13, followers: 103 },
    contributions: { ...contributions, total: days.reduce((total, day) => total + day.contributionCount, 0), days },
    languages: [
      { name: "JavaScript", color: "#f1e05a", size: 44 },
      { name: "C++", color: "#f34b7d", size: 28 },
      { name: "Vue", color: "#41b883", size: 16 },
      { name: "HTML", color: "#e34c26", size: 8 },
      { name: "CSS", color: "#563d7c", size: 4 }
    ]
  };
}

function summarizeDays(days) {
  let longest = { length: 0, startDate: null, endDate: null };
  let startDate = null;
  let count = 0;
  for (const day of days) {
    if (day.contributionCount > 0) {
      startDate ??= day.date;
      count += 1;
      if (count > longest.length) longest = { length: count, startDate, endDate: day.date };
    } else {
      startDate = null;
      count = 0;
    }
  }
  let currentStreak = 0;
  let last = days.length - 1;
  if (days[last]?.contributionCount === 0) last -= 1;
  for (; last >= 0 && days[last].contributionCount > 0; last -= 1) currentStreak += 1;
  return {
    currentStreak,
    longestStreak: longest.length,
    longestStreakStart: longest.startDate,
    longestStreakEnd: longest.endDate
  };
}

let data;
try {
  data = JSON.parse(await fs.readFile(path.join(profileDir, "data", "github.json"), "utf8"));
  if (data.sample !== false) throw new Error("Fetched GitHub data must set sample to false.");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  data = createSampleData();
  console.log("Using labeled sample data; run npm run fetch with GITHUB_TOKEN for real numbers.");
}

async function avatarPixels(theme) {
  const imagePath = path.resolve(rootDir, config.avatar ?? "");
  const { data: pixels, info } = await sharp(imagePath)
    .rotate()
    .resize(40, 40, { fit: "cover", position: "attention" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const samples = [
    [0, 0], [39, 0], [0, 39], [39, 39]
  ].map(([x, y]) => {
    const offset = (y * 40 + x) * info.channels;
    return [pixels[offset], pixels[offset + 1], pixels[offset + 2]];
  });
  const background = [0, 1, 2].map(channel =>
    samples.reduce((sum, pixel) => sum + pixel[channel], 0) / samples.length
  );
  const palette = palettes[theme];
  let output = "";
  for (let y = 0; y < 40; y += 1) {
    for (let x = 0; x < 40; x += 1) {
      const offset = (y * 40 + x) * info.channels;
      const rgb = [pixels[offset], pixels[offset + 1], pixels[offset + 2]];
      const difference = Math.hypot(rgb[0] - background[0], rgb[1] - background[1], rgb[2] - background[2]);
      const lightness = (rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722) / 255;
      const shade = Math.min(6, Math.floor(lightness * 7));
      const fill = difference < 46 ? palette.empty : palette.avatarShades[shade];
      output += `<g class="sq" style="--delay:${((y * 40 + x) / 1599 * 2.2).toFixed(3)}s">${rect(42 + x * 9, 48 + y * 9, 7, 7, fill, 1.5)}</g>`;
    }
  }
  return output;
}

const pixelLetters = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  0: ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  2: ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  4: ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  5: ["11111", "10000", "10000", "11110", "00001", "00001", "11110"],
  6: ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  9: ["01110", "10001", "10001", "01111", "00001", "00001", "01110"]
};

function pixelName(name, palette) {
  const cell = 15;
  const step = 18;
  let pixels = "";
  [...name.toUpperCase()].forEach((character, characterIndex) => {
    const bitmap = pixelLetters[character];
    if (!bitmap) return;
    bitmap.forEach((row, y) => [...row].forEach((on, x) => {
      if (on !== "1") return;
      pixels += `<g class="name-pixel sq" style="--delay:${((characterIndex * 35 + y * 5 + x) / (name.length * 35) * 2.2).toFixed(3)}s">${rect(540 + characterIndex * step * 6 + x * step, 100 + y * step, cell, cell, palette.text, 2)}</g>`;
    }));
  });
  return pixels;
}

function randomSeed(value) {
  return [...value].reduce((seed, character) => (seed * 31 + character.charCodeAt(0)) >>> 0, 7);
}

function randomGraph(name, palette) {
  let seed = randomSeed(name);
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  let squares = "";
  for (let y = 0; y < 20; y += 1) {
    for (let x = 0; x < 54; x += 1) {
      const value = next();
      const fill = value < 0.48 ? palette.empty : palette.shades[Math.floor(value * palette.shades.length) % palette.shades.length];
      squares += rect(520 + x * 12, 72 + y * 12, 7, 7, fill, 2);
    }
  }
  return squares;
}

async function cardShell(title, body, theme, width, height, sample = false) {
  const palette = palettes[theme];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<style>
@font-face{font-family:JetBrainsMono;src:url(data:font/woff2;base64,FONT_DATA) format('woff2');font-weight:100 900}
text{font-family:JetBrainsMono,monospace}
.sq{transform-box:fill-box;transform-origin:center;animation:tile 12s cubic-bezier(.2,.7,.2,1) infinite both;animation-delay:var(--delay,0s)}
.tile-flip{transform-box:fill-box;transform-origin:center;animation:flip 12s ease-in-out infinite both;animation-delay:var(--delay,0s)}
.drop{animation-name:drop}
.sq:nth-child(odd){animation-timing-function:cubic-bezier(.2,.7,.2,1)}
@keyframes tile{0%,55%,100%{opacity:1;transform:scale(1)}59%,67%{opacity:0;transform:scale(.3)}68%{opacity:0}79%{opacity:1;transform:scale(1)}}
@keyframes flip{0%,55%,100%{opacity:1;transform:rotateX(0)}59%,67%{opacity:0;transform:rotateX(88deg)}68%{opacity:0;transform:rotateX(88deg)}79%{opacity:1;transform:rotateX(0)}}
@keyframes drop{0%,55%,100%{opacity:1;transform:translateY(0)}59%,67%{opacity:0;transform:translateY(-18px) scale(.3)}68%{opacity:0;transform:translateY(-18px) scale(.3)}79%{opacity:1;transform:translateY(0) scale(1)}}
@keyframes draw{0%,55%,100%{stroke-dashoffset:0}59%,67%{stroke-dashoffset:1000}79%{stroke-dashoffset:0}}
@keyframes sweep{0%,58%,100%{transform:translateX(-700px);opacity:0}64%{opacity:.8}79%{transform:translateX(700px);opacity:0}}
@media(prefers-reduced-motion:reduce){.sq,.tile-flip,.branch,.sweep{animation:none!important;opacity:1!important;transform:none!important;stroke-dashoffset:0!important}}
</style>
<rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="18" fill="${palette.bg}" stroke="${palette.border}" stroke-width="2"/>
${textNode(30, 42, title, palette.text, 16, 'font-weight="700" letter-spacing="1"')}
${sample ? textNode(width - 30, 41, "Sample data", palette.muted, 11, 'text-anchor="end"') : ""}
${body}
</svg>`;
  const plainText = [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)]
    .map(([, value]) => value.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'"))
    .join(" ");
  const subset = await subsetFont(fontBuffer, plainText, { targetFormat: "woff2", variationAxes: { wght: 400 } });
  return svg.replace("FONT_DATA", subset.toString("base64"));
}

async function writeCard(filename, content) {
  await fs.writeFile(path.join(cardsDir, filename), content);
}

const formatDate = date => date
  ? new Intl.DateTimeFormat("en", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`))
  : "n/a";
const themes = ["light", "dark"];
await fs.mkdir(cardsDir, { recursive: true });
for (const filename of await fs.readdir(cardsDir)) {
  if (filename.endsWith(".svg")) await fs.unlink(path.join(cardsDir, filename));
}

for (const theme of themes) {
  const palette = palettes[theme];

  const avatar = await avatarPixels(theme);
  const optionalDetails = [
    config.role ? textNode(540, 294, config.role, palette.text, 16) : "",
    config.location ? textNode(540, config.role ? 322 : 294, config.location, palette.muted, 14) : ""
  ].join("");
  const header = `${avatar}${randomGraph(config.username, palette)}${pixelName(config.name, palette)}
${textNode(540, 265, `github.com/${config.username}`, palette.muted, 16)}${optionalDetails}
<rect class="sweep" x="540" y="93" width="70" height="150" fill="${palette.shades[2]}" opacity="0" style="animation: sweep 12s ease-in-out infinite"/>`;
  await writeCard(`header-${theme}.svg`, await cardShell("HELLO, WORLD", header, theme, 1280, 420));

  const entries = (config.about ?? []).slice(0, 12);
  const aboutHeight = Math.max(160, 92 + entries.length * 44);
  const aboutLines = entries.map((entry, index) => {
    const message = typeof entry === "string" ? entry : entry.message;
    const date = typeof entry === "string" ? "" : entry.date;
    const hash = hashMessage(message);
    const y = 88 + index * 44;
    return `<g class="sq" style="--delay:${(index * 0.08).toFixed(2)}s">
${rect(48, y - 10, 10, 10, palette.shades[index % palette.shades.length], 2)}
${textNode(74, y, hash, palette.muted, 12)}
${textNode(160, y, message, palette.text, 14)}
${textNode(1190, y, date ? formatDate(date) : "", palette.muted, 12, 'text-anchor="end"')}
</g>`;
  }).join("");
  const branchEnd = 80 + Math.max(1, entries.length) * 44;
  const aboutBody = `<path class="branch" d="M53 82 V${branchEnd}" fill="none" stroke="${palette.shades[1]}" stroke-width="2" stroke-dasharray="1000" stroke-dashoffset="0" style="animation:draw 12s ease-in-out infinite"/>
${textNode(47, 69, "●", palette.shades[2], 15)}
${textNode(74, 69, "(HEAD -> main)", palette.shades[2], 12)}
${aboutLines || textNode(74, 112, "No public about entries configured.", palette.muted, 14)}`;
  await writeCard(`about-${theme}.svg`, await cardShell("ABOUT · GIT LOG", aboutBody, theme, 1280, aboutHeight));

  const stackTiles = config.stack.map((item, index) => {
    const column = index % 8;
    const row = Math.floor(index / 8);
    const x = 28 + column * 153;
    const y = 78 + row * 84;
    const logo = iconMarkup(item, x + 12, y + 22, 24, palette.text);
    const label = item.length > 16 ? `${item.slice(0, 14)}…` : item;
    return `<g class="tile-flip" style="animation-delay:${(index / Math.max(1, config.stack.length - 1) * 2.2).toFixed(3)}s">
${rect(x, y, 142, 68, palette.empty, 8, `stroke="${palette.border}"`)}
${logo}
${textNode(x + 46, y + 39, label, palette.text, 12)}
</g>`;
  }).join("");
  await writeCard(`stack-${theme}.svg`, await cardShell("TOOLBOX", stackTiles, theme, 1280, 260));

  const statNames = ["commits", "pullRequests", "issues", "stars", "repos"];
  const statLabels = ["COMMITS", "PULL REQUESTS", "ISSUES", "STARS", "REPOS"];
  const statBlocks = statNames.map((key, index) => {
    const value = Math.max(0, Number(data.stats?.[key] ?? 0));
    const blocks = Math.min(11, Math.max(1, Math.ceil(Math.log10(value + 1) * 3.2)));
    const x = 28 + index * 117;
    const baseY = 224;
    let tower = "";
    for (let block = 0; block < blocks; block += 1) {
      const y = baseY - (block + 1) * 14;
      const fill = palette.shades[(index + block) % palette.shades.length];
      tower += `<g class="sq drop" style="--delay:${((block + index * 2) / 18 * 2.2).toFixed(3)}s">${rect(x, y, 76, 11, fill, 2)}</g>`;
    }
    return `${tower}
${textNode(x + 38, baseY - blocks * 14 - 9, value.toLocaleString("en-US"), palette.text, 16, 'font-weight="700" text-anchor="middle"')}
${textNode(x + 38, 244, statLabels[index], palette.muted, 9, 'text-anchor="middle"')}`;
  }).join("");
  await writeCard(`stats-${theme}.svg`, await cardShell("GITHUB STATS", statBlocks, theme, 630, 270, data.sample));

  const languages = [...(data.languages ?? [])].filter(language => language.size > 0);
  const languageTotal = languages.reduce((sum, language) => sum + language.size, 0);
  const percentages = languages.map(language => ({
    ...language,
    share: languageTotal ? (language.size / languageTotal) * 100 : 0
  }));
  const buckets = percentages.map(language => ({ ...language, percent: Math.floor(language.share) }));
  let remainder = 100 - buckets.reduce((sum, language) => sum + language.percent, 0);
  [...buckets].sort((a, b) => (b.share - b.percent) - (a.share - a.percent))
    .slice(0, remainder).forEach(language => { language.percent += 1; });
  const cells = buckets.flatMap(language => Array.from({ length: language.percent }, () => language));
  const languageSquares = Array.from({ length: 100 }, (_, index) => {
    const language = cells[index];
    const x = 30 + (index % 10) * 27;
    const y = 77 + Math.floor(index / 10) * 27;
    const fill = language?.color || palette.empty;
    return `<g class="sq" style="--delay:${(index / 99 * 2.2).toFixed(3)}s">${rect(x, y, 20, 20, fill, 3)}</g>`;
  }).join("");
  const legendItems = buckets.slice(0, 5).map((language, index) => {
    const y = 93 + index * 35;
    return `${rect(325, y - 11, 12, 12, language.color || palette.shades[index % 4], 3)}
${textNode(348, y, language.name, palette.text, 12)}
${textNode(580, y, `${language.percent}%`, palette.muted, 12, 'text-anchor="end"')}`;
  }).join("");
  const languageBody = `${languageSquares}${legendItems || textNode(326, 100, "No language data.", palette.muted, 12)}`;
  await writeCard(`languages-${theme}.svg`, await cardShell("LANGUAGES · 1% EACH", languageBody, theme, 630, 390, data.sample));

  const days = data.contributions?.days ?? [];
  const longestStart = data.contributions?.longestStreakStart;
  const longestEnd = data.contributions?.longestStreakEnd;
  const streakSquares = days.map((day, index) => {
    const xIndex = Math.floor(index / 7);
    const yIndex = index % 7;
    const x = 34 + xIndex * 11;
    const y = 84 + yIndex * 18;
    const count = day.contributionCount ?? 0;
    const level = count === 0 ? -1 : Math.min(palette.shades.length - 1, Math.floor(Math.log2(count)));
    const fill = level < 0 ? palette.empty : palette.shades[level];
    const inLongest = longestStart && longestEnd && day.date >= longestStart && day.date <= longestEnd;
    const delay = (index / Math.max(1, days.length - 1) * 2.2).toFixed(3);
    return `<g class="sq" style="--delay:${delay}s">${rect(x, y, 8, 13, inLongest ? palette.shades.at(-1) : fill, 2, inLongest ? `stroke="${palette.text}" stroke-width="0.8"` : "")}</g>`;
  }).join("");
  const streakStats = `<g>
${textNode(700, 112, Number(data.contributions?.total ?? 0).toLocaleString("en-US"), palette.text, 31, 'font-weight="700"')}
${textNode(700, 136, "TOTAL CONTRIBUTIONS", palette.muted, 11)}
${textNode(700, 183, `${data.contributions?.currentStreak ?? 0} days`, palette.text, 22)}
${textNode(700, 204, "CURRENT STREAK", palette.muted, 11)}
${textNode(940, 183, `${data.contributions?.longestStreak ?? 0} days`, palette.text, 22)}
${textNode(940, 204, "LONGEST STREAK", palette.muted, 11)}
${textNode(940, 236, `${formatDate(longestStart)} — ${formatDate(longestEnd)}`, palette.muted, 11)}</g>`;
  const monthLabels = days.filter((day, index) => index % 7 === 0 && day.date.endsWith("-01"))
    .map(day => {
      const index = days.indexOf(day);
      return textNode(34 + Math.floor(index / 7) * 11, 75, new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" }).format(new Date(`${day.date}T00:00:00Z`)), palette.muted, 8);
    }).join("");
  const streakBody = `${monthLabels}${streakSquares}${streakStats}`;
  await writeCard(`streak-${theme}.svg`, await cardShell("CONTRIBUTION YEAR", streakBody, theme, 1280, 280, data.sample));

  await writeCard(`projects-heading-${theme}.svg`, await cardShell("PROJECTS", textNode(31, 83, "Four public repositories", palette.muted, 14), theme, 1280, 118));
  for (const [index, project] of config.projects.entries()) {
    const body = `${rect(24, 59, 582, 150, palette.empty, 12, `stroke="${palette.border}"`)}
${textNode(46, 94, project.name, palette.text, 19, 'font-weight="700"')}
${textNode(46, 124, project.description, palette.muted, 12)}
<circle cx="53" cy="158" r="5" fill="${project.languageColor || palette.shades[2]}"/>
${textNode(67, 163, project.language, palette.text, 12)}
${textNode(46, 190, (project.tags ?? []).join("  ·  "), palette.muted, 11)}`;
    await writeCard(`project-${index + 1}-${theme}.svg`, await cardShell("FEATURED REPOSITORY", body, theme, 630, 230));
  }

  for (const [index, link] of config.links.entries()) {
    const logo = iconMarkup(link.icon, 28, 30, 24, palette.text);
    const linkBody = `${rect(2, 2, 276, 72, palette.empty, 12, `stroke="${palette.border}"`)}
${logo}
${textNode(67, 49, link.label, palette.text, 16, 'font-weight="700"')}`;
    await writeCard(`link-${index + 1}-${theme}.svg`, await cardShell("", linkBody, theme, 280, 78));
  }

  const footerSquares = Array.from({ length: 28 }, (_, index) => {
    const fill = palette.shades[index % palette.shades.length];
    return `<g class="sq" style="--delay:${(index / 27 * 2.2).toFixed(3)}s">${rect(36 + index * 24, 105, 16, 16, fill, 3)}</g>`;
  }).join("");
  const footerBody = `${textNode(36, 82, "git push origin main", palette.text, 16, 'font-weight="700"')}
${footerSquares}
${textNode(36, 156, "Everything up-to-date", palette.muted, 13)}`;
  await writeCard(`footer-${theme}.svg`, await cardShell("STATUS", footerBody, theme, 1280, 190));
}

const picture = (name, alt, width = "100%", link = null) => {
  const content = `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" alt="${esc(alt)}" width="${width}"></picture>`;
  return link ? `<a href="${esc(link)}">${content}</a>` : content;
};
const projectMarkup = config.projects.map((project, index) =>
  picture(`project-${index + 1}`, `${project.name}: ${project.description}`, "49%", project.url)
).join("\n");
const linkMarkup = config.links.map((link, index) =>
  picture(`link-${index + 1}`, `${link.label} link button`, "23%", link.url)
).join("\n");
const readme = `<!-- Generated by profile/render.mjs. Edit profile/config.json, then rebuild. -->

${picture("header", `${config.name}, GitHub profile header`)}

${picture("about", "About and commit log")}

${picture("stack", "Technology stack")}

<div align="center">
${picture("stats", "GitHub commits, pull requests, issues, stars, and repositories", "49%")} ${picture("languages", "Programming language usage", "49%")}
</div>

${picture("streak", "Contribution calendar and streak")}

${picture("projects-heading", "Featured projects")}

<div align="center">
${projectMarkup}
</div>

<div align="center">
${linkMarkup}
</div>

${picture("footer", "git push origin main; Everything up-to-date")}
`;
await fs.writeFile(path.join(rootDir, "README.md"), readme);
console.log("Rendered light and dark SVG cards and README.md.");
