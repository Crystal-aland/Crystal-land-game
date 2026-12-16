import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

function readEnvFile(path) {
  if (!existsSync(path)) return {};
  const out = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) out[match[1]] = match[2].trim();
  }
  return out;
}

const fileEnv = readEnvFile(resolve(".env"));
const token = (process.env.GH_TOKEN || fileEnv.GH_TOKEN || "").trim();
const repo = (process.env.GH_REPO || fileEnv.GH_REPO || "").trim();
const tag = (process.argv[2] || process.env.RELEASE_TAG || "v1.0.0").trim();
const apkPath = resolve(process.argv[3] || "dist/crystal-land-android.apk");

if (!token) {
  console.error("GH_TOKEN is missing. Add a fine-grained GitHub token with Contents: Read and write to .env as GH_TOKEN=...");
  process.exit(1);
}
if (!repo || !/^[^/\s]+\/[^/\s]+$/.test(repo)) {
  console.error("GH_REPO is missing or invalid. Set GH_REPO=owner/repo in .env.");
  process.exit(1);
}
if (!existsSync(apkPath)) {
  console.error(`APK not found at ${apkPath}. Run bun run android:build first.`);
  process.exit(1);
}

const apiBase = "https://api.github.com";
const headers = {
  Authorization: `Bearer ${token}`,
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "crystal-land-release-script",
};

async function api(path, init = {}) {
  const res = await fetch(`${apiBase}${path}`, { ...init, headers: { ...headers, ...(init.headers || {}) } });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status}: ${data?.message ?? text}`);
  }
  return data;
}

const releaseName = `Crystal Land ${tag}`;
let release = null;

const existing = await api(`/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`).catch(() => null);
if (existing) {
  release = await api(`/repos/${repo}/releases/${existing.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: releaseName, draft: false, prerelease: false, make_latest: "true" }),
  });
} else {
  release = await api(`/repos/${repo}/releases`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tag_name: tag,
      name: releaseName,
      generate_release_notes: true,
      draft: false,
      prerelease: false,
      make_latest: "true",
    }),
  });
}

const assetName = "crystal-land-android.apk";
for (const asset of release.assets ?? []) {
  if (asset.name === assetName) {
    await api(`/repos/${repo}/releases/assets/${asset.id}`, { method: "DELETE" });
  }
}

const apk = readFileSync(apkPath);
const uploadUrl = release.upload_url.replace(/\{.*\}$/, "");
const uploadRes = await fetch(`${uploadUrl}?name=${encodeURIComponent(assetName)}`, {
  method: "POST",
  headers: {
    ...headers,
    "Content-Type": "application/vnd.android.package-archive",
    "Content-Length": String(statSync(apkPath).size),
  },
  body: apk,
});
if (!uploadRes.ok) {
  const text = await uploadRes.text();
  throw new Error(`Asset upload failed (${uploadRes.status}): ${text}`);
}

console.log(`Released ${tag}: ${release.html_url}`);
