import fs from "node:fs/promises";
import config from "./config.json" with { type: "json" };

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log("GITHUB_TOKEN is not set. Keeping sample data.");
  process.exit(0);
}

const query = `
query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel } }
      }
    }
    pullRequests { totalCount }
    issues { totalCount }
    repositories(ownerAffiliations: OWNER, privacy: PUBLIC, first: 100, isFork: false) {
      totalCount
      nodes { stargazerCount languages(first: 10, orderBy: {field: SIZE, direction: DESC}) {
        edges { size node { name color } }
      } }
    }
    starredRepositories { totalCount }
    followers { totalCount }
  }
}`;

const response = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "User-Agent": "github-squares-profile"
  },
  body: JSON.stringify({ query, variables: { login: config.username } })
});
if (!response.ok) throw new Error(`GitHub API error: ${response.status} ${await response.text()}`);
const payload = await response.json();
if (payload.errors?.length) throw new Error(payload.errors.map(e => e.message).join("; "));
const user = payload.data.user;
if (!user) throw new Error(`GitHub user "${config.username}" was not found.`);

const repos = user.repositories.nodes;
const languageTotals = new Map();
for (const repo of repos) for (const edge of repo.languages.edges) {
  const old = languageTotals.get(edge.node.name) || { name: edge.node.name, color: edge.node.color, size: 0 };
  old.size += edge.size;
  languageTotals.set(edge.node.name, old);
}
const languages = [...languageTotals.values()].sort((a,b) => b.size-a.size).slice(0, 8);
const stars = repos.reduce((sum, repo) => sum + repo.stargazerCount, 0);
const weeks = user.contributionsCollection.contributionCalendar.weeks.flatMap(w => w.contributionDays);
let longest = 0, current = 0, run = 0;
for (const day of weeks) {
  if (day.contributionCount > 0) { run++; longest = Math.max(longest, run); }
  else run = 0;
}
for (let i = weeks.length - 1; i >= 0 && weeks[i].contributionCount > 0; i--) current++;

const data = {
  sample: false,
  fetchedAt: new Date().toISOString(),
  stats: {
    pullRequests: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars,
    repos: user.repositories.totalCount,
    followers: user.followers.totalCount
  },
  contributions: {
    total: user.contributionsCollection.contributionCalendar.totalContributions,
    days: weeks,
    currentStreak: current,
    longestStreak: longest
  },
  languages: languages.map(l => ({ name: l.name, color: l.color || "#8b949e", size: l.size })),
};
await fs.mkdir("profile/data", { recursive: true });
await fs.writeFile("profile/data/github.json", JSON.stringify(data, null, 2));
console.log("GitHub profile data updated.");
