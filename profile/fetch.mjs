import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const profileDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.dirname(profileDir);
const config = JSON.parse(await fs.readFile(path.join(profileDir, "config.json"), "utf8"));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log("GITHUB_TOKEN is not set; the renderer will use labeled sample data.");
  process.exit(0);
}

const query = `
query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      totalCommitContributions
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel } }
      }
    }
    pullRequests { totalCount }
    issues { totalCount }
    repositories(ownerAffiliations: OWNER, privacy: PUBLIC, first: 100, isFork: false) {
      totalCount
      nodes {
        stargazerCount
        languages(first: 10, orderBy: {field: SIZE, direction: DESC}) {
          edges { size node { name color } }
        }
      }
    }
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
if (!response.ok) {
  throw new Error(`GitHub GraphQL request failed with HTTP ${response.status}.`);
}

const payload = await response.json();
if (payload.errors?.length) {
  throw new Error(`GitHub GraphQL request failed: ${payload.errors.map(error => error.message).join("; ")}`);
}

const user = payload.data?.user;
if (!user) throw new Error(`GitHub user "${config.username}" was not found.`);

const repositories = user.repositories.nodes;
const languageTotals = new Map();
for (const repository of repositories) {
  for (const edge of repository.languages.edges) {
    const language = languageTotals.get(edge.node.name) ?? {
      name: edge.node.name,
      color: edge.node.color || "#8b949e",
      size: 0
    };
    language.size += edge.size;
    languageTotals.set(edge.node.name, language);
  }
}

const days = user.contributionsCollection.contributionCalendar.weeks.flatMap(week => week.contributionDays);
let longest = { length: 0, startDate: null, endDate: null };
let runStart = null;
let runLength = 0;
for (const day of days) {
  if (day.contributionCount > 0) {
    runStart ??= day.date;
    runLength += 1;
    if (runLength > longest.length) {
      longest = { length: runLength, startDate: runStart, endDate: day.date };
    }
  } else {
    runStart = null;
    runLength = 0;
  }
}

let currentStreak = 0;
let cursor = days.length - 1;
if (days[cursor]?.contributionCount === 0) cursor -= 1;
for (; cursor >= 0 && days[cursor].contributionCount > 0; cursor -= 1) currentStreak += 1;

const data = {
  sample: false,
  stats: {
    commits: user.contributionsCollection.totalCommitContributions,
    pullRequests: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars: repositories.reduce((total, repository) => total + repository.stargazerCount, 0),
    repos: user.repositories.totalCount,
    followers: user.followers.totalCount
  },
  contributions: {
    total: user.contributionsCollection.contributionCalendar.totalContributions,
    days,
    currentStreak,
    longestStreak: longest.length,
    longestStreakStart: longest.startDate,
    longestStreakEnd: longest.endDate
  },
  languages: [...languageTotals.values()].sort((a, b) => b.size - a.size)
};

const dataDir = path.join(profileDir, "data");
await fs.mkdir(dataDir, { recursive: true });
await fs.writeFile(path.join(dataDir, "github.json"), `${JSON.stringify(data, null, 2)}\n`);
console.log("GitHub profile data updated.");
