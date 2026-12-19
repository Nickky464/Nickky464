import fs from "node:fs/promises";
import path from "node:path";
import config from "./config.json" with { type: "json" };

const sample = {
  sample: true,
  stats: { pullRequests: 18, issues: 7, stars: 42, repos: 12, followers: 86 },
  contributions: { total: 734, currentStreak: 4, longestStreak: 21, days: Array.from({length: 371}, (_,i) => {
    const count = (i * 17 + Math.floor(i/7) * 3) % 6;
    return { date: new Date(Date.now() - (370-i)*86400000).toISOString().slice(0,10), contributionCount: count };
  }) },
  languages: [
    {name:"TypeScript",color:"#3178c6",size:48},{name:"JavaScript",color:"#f1e05a",size:22},
    {name:"Python",color:"#3572A5",size:14},{name:"CSS",color:"#563d7c",size:9},{name:"HTML",color:"#e34c26",size:7}
  ]
};
let data = sample;
try { data = JSON.parse(await fs.readFile("profile/data/github.json", "utf8")); }
catch { console.log("Using sample data. Add GITHUB_TOKEN to fetch real GitHub numbers."); }

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const palettes = {
  dark: { bg:"#140A0B", border:"#2E1A1C", text:"#FBF3EC", muted:"#A98F8B", empty:"#24100F", shades:["#5A0D12","#9A1218","#E1141A","#FF5A5E"] },
  light:{ bg:"#FBF3EC", border:"#EAD3CC", text:"#1E0B0C", muted:"#7A5E5A", empty:"#F1E2DD", shades:["#F7C6BF","#F08A80","#E1141A","#9A0B10"] }
};
const rect = (x,y,w,h,fill,rx=3) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"/>`;
function svgCard(title, body, theme, width=1280, height=250, sampleLabel=data.sample) {
  const p=palettes[theme];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <style>
    text{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
    .sq{transform-box:fill-box;transform-origin:center;animation:pop 11s infinite}
    .sq:nth-child(3n){animation-delay:.12s}.sq:nth-child(4n){animation-delay:.24s}
    @keyframes pop{0%,8%{opacity:0;transform:scale(.25)}18%,78%{opacity:1;transform:scale(1)}92%,100%{opacity:0;transform:scale(.25)}}
    @media(prefers-reduced-motion:reduce){.sq{animation:none;opacity:1;transform:none}}
  </style>
  <rect x="1" y="1" width="${width-2}" height="${height-2}" rx="18" fill="${p.bg}" stroke="${p.border}" stroke-width="2"/>
  <text x="32" y="43" fill="${p.text}" font-size="20" font-weight="700">${esc(title)}</text>
  ${sampleLabel ? `<text x="${width-32}" y="42" fill="${p.muted}" font-size="12" text-anchor="end">SAMPLE DATA</text>` : ""}
  ${body}
  </svg>`;
}
function writePair(name, light, dark) {
  return fs.writeFile(`profile/cards/${name}-light.svg`, light) && fs.writeFile(`profile/cards/${name}-dark.svg`, dark);
}
await fs.mkdir("profile/cards", {recursive:true});
const name = (config.name || "YOUR NAME").slice(0,18);
const headerBody = (theme) => {
  const p=palettes[theme]; let squares="";
  // Pixel-art avatar placeholder: a friendly abstract 40x40 silhouette until avatar.jpg is supplied.
  for(let y=0;y<20;y++) for(let x=0;x<20;x++){
    const face = ((x-9.5)**2/58 + (y-9.5)**2/82) < 1;
    const hair = y<6 && x>3 && x<16;
    const color = hair ? p.shades[3] : face ? p.shades[(x+y)%4] : p.empty;
    squares += `<g class="sq">${rect(36+x*8,82+y*8,6,6,color,1.5)}</g>`;
  }
  return `${squares}
    <text x="250" y="150" fill="${p.text}" font-size="48" font-weight="800">${esc(name)}</text>
    <text x="252" y="198" fill="${p.muted}" font-size="20">${esc(config.role)}</text>
    <text x="252" y="232" fill="${p.muted}" font-size="16">${esc(config.location)}</text>
    <text x="36" y="380" fill="${p.muted}" font-size="13">A profile built one square at a time.</text>`;
};
for (const t of ["light","dark"]) {
  await fs.writeFile(`profile/cards/header-${t}.svg`, svgCard("HELLO, WORLD",headerBody(t),t,1280,420,false));
  const p=palettes[t];
  const about = (config.about||[]).map((line,i)=>`<g><circle cx="54" cy="${92+i*42}" r="5" fill="${p.shades[i%4]}"/><text x="78" y="${98+i*42}" fill="${p.muted}" font-size="12">0x${(i+1).toString(16).padStart(6,"0")}</text><text x="160" y="${98+i*42}" fill="${p.text}" font-size="16">${esc(line)}</text></g>`).join("");
  await fs.writeFile(`profile/cards/about-${t}.svg`,svgCard("ABOUT",`<path d="M54 92 V${92+(config.about.length-1)*42}" stroke="${p.shades[1]}" stroke-width="3"/>${about}`,t,1280,280,false));
  const stack=(config.stack||[]).slice(0,16).map((s,i)=>{const x=36+(i%8)*151,y=78+Math.floor(i/8)*80;return `<g class="sq">${rect(x,y,132,58,p.empty,8)}<text x="${x+66}" y="${y+35}" text-anchor="middle" fill="${p.text}" font-size="13">${esc(s)}</text></g>`}).join("");
  await fs.writeFile(`profile/cards/stack-${t}.svg`,svgCard("TOOLBOX",stack,t,1280,260,false));
  const stats = Object.entries(data.stats).map(([k,v],i)=>{const x=22+i*120,h=28+Math.log10(v+1)*34,y=205-h;return `${rect(x,y,76,h,p.shades[i%4],5)}<text x="${x+38}" y="${y-10}" text-anchor="middle" fill="${p.text}" font-size="18" font-weight="700">${v}</text><text x="${x+38}" y="232" text-anchor="middle" fill="${p.muted}" font-size="10">${esc(k.toUpperCase())}</text>`}).join("");
  await fs.writeFile(`profile/cards/stats-${t}.svg`,svgCard("GITHUB STATS",stats,t,630,270,data.sample));
  const langs=data.languages||[]; const total=langs.reduce((a,l)=>a+l.size,0)||1;
  let squares=""; for(let i=0;i<100;i++){const pct=(i+.5)/100;let acc=0,lang=langs.find(l=>{acc+=l.size/total;return pct<=acc})||langs.at(-1);const x=35+(i%10)*27,y=80+Math.floor(i/10)*27;squares+=`<g class="sq">${rect(x,y,20,20,lang?.color||p.empty,3)}</g>`;}
  const legend=langs.slice(0,5).map((l,i)=>`<circle cx="345" cy="${92+i*31}" r="5" fill="${l.color}"/><text x="360" y="${97+i*31}" fill="${p.text}" font-size="13">${esc(l.name)} ${Math.round(l.size/total*100)}%</text>`).join("");
  await fs.writeFile(`profile/cards/languages-${t}.svg`,svgCard("LANGUAGES",squares+legend,t,630,390,data.sample));
  const days=data.contributions.days||[]; let grid="";
  days.slice(-364).forEach((d,i)=>{const x=34+(i%52)*12,y=85+Math.floor(i/52)*17;const c=d.contributionCount||0;const fill=c===0?p.empty:p.shades[Math.min(3,Math.ceil(c/3)-1)];grid+=`<g class="sq">${rect(x,y,8,11,fill,2)}</g>`;});
  const c=data.contributions;
  const streakText=`<text x="700" y="125" fill="${p.text}" font-size="34" font-weight="700">${c.total}</text><text x="700" y="150" fill="${p.muted}" font-size="13">TOTAL CONTRIBUTIONS</text><text x="700" y="205" fill="${p.text}" font-size="27">${c.currentStreak} days</text><text x="700" y="228" fill="${p.muted}" font-size="13">CURRENT STREAK</text><text x="950" y="205" fill="${p.text}" font-size="27">${c.longestStreak} days</text><text x="950" y="228" fill="${p.muted}" font-size="13">LONGEST STREAK</text>`;
  await fs.writeFile(`profile/cards/streak-${t}.svg`,svgCard("CONTRIBUTION YEAR",grid+streakText,t,1280,280,data.sample));
  const projectCards=(config.projects||[]).slice(0,4).map((pr,i)=>{const x=34+(i%2)*610,y=80+Math.floor(i/2)*145;return `<a href="${esc(pr.url)}">${rect(x,y,570,118,p.empty,10)}<text x="${x+22}" y="${y+34}" fill="${p.text}" font-size="19" font-weight="700">${esc(pr.name)}</text><text x="${x+22}" y="${y+62}" fill="${p.muted}" font-size="13">${esc(pr.description).slice(0,62)}</text><text x="${x+22}" y="${y+91}" fill="${p.shades[2]}" font-size="12">${esc(pr.language)} · ${esc((pr.tags||[]).join(" · "))}</text></a>`}).join("");
  await fs.writeFile(`profile/cards/projects-${t}.svg`,svgCard("FEATURED PROJECTS",projectCards,t,1280,390,false));
  const links=(config.links||[]).map((l,i)=>{const x=35+i*305;return `<a href="${esc(l.url)}">${rect(x,90,270,68,p.empty,10)}<text x="${x+135}" y="131" text-anchor="middle" fill="${p.text}" font-size="16">${esc(l.label)}</text></a>`}).join("");
  await fs.writeFile(`profile/cards/links-${t}.svg`,svgCard("FIND ME AROUND THE WEB",links,t,1280,210,false));
  const footer=`<text x="36" y="112" fill="${p.text}" font-size="22" font-weight="700">PROFILE SYNC COMPLETE</text>${Array.from({length:24},(_,i)=>rect(36+i*27,145,18,18,i<21?p.shades[i%4]:p.empty,3)).join("")}<text x="36" y="198" fill="${p.muted}" font-size="14">Everything up-to-date.</text>`;
  await fs.writeFile(`profile/cards/footer-${t}.svg`,svgCard("STATUS",footer,t,1280,235,false));
}
const pic = (file,alt) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${file}-dark.svg"><img src="profile/cards/${file}-light.svg" alt="${alt}" width="100%"></picture>`;
const half = (file,alt) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${file}-dark.svg"><img src="profile/cards/${file}-light.svg" alt="${alt}" width="49%"></picture>`;
const readme = `<!-- Generated by profile/render.mjs. Edit profile/config.json, then rebuild. -->\n\n${pic("header","Animated pixel-square profile header")}\n\n${pic("about","About me")}\n\n${pic("stack","Technology stack")}\n\n<div align="center">\n${half("stats","GitHub stats")} ${half("languages","Programming languages")}\n</div>\n\n${pic("streak","Contribution calendar and streak")}\n\n${pic("projects","Featured projects")}\n\n${pic("links","Social links")}\n\n${pic("footer","Profile update status")}\n`;
await fs.writeFile("README.md",readme);
console.log("Rendered light/dark SVG cards and README.md.");
