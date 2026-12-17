#!/usr/bin/env node
// Builds the HI Engine package for the OpenAI plugin directory (ChatGPT and Codex).
//
// Usage: node openai/build.mjs
// Output: dist/hi-engine-openai.zip. Upload it at platform.openai.com/plugins.
//
// The script first checks the package against the OpenAI submission rules
// (developers.openai.com/plugins/deploy/submission, read 2026-12-17). It stops
// with a list of errors when a check fails, and it builds no ZIP then.
// It needs Node 18 or later and the `zip` command. It sends nothing over the network.
//
// The ZIP holds openai/plugin.json and openai/mcp.json at its root, the skills/
// folder and the icon. Claude does not read the openai/ folder.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (rel) => JSON.parse(readFileSync(path.join(root, rel), "utf8"));

const plugin = readJson("openai/plugin.json");
const mcp = readJson("openai/mcp.json");
const claude = readJson(".claude-plugin/plugin.json");

const errors = [];
const notes = [];
const check = (ok, message) => {
  if (!ok) errors.push(message);
};
const isHttps = (value) => typeof value === "string" && /^https:\/\/[^\s@]+$/.test(value);

// Package identity. The name and the version must be the same as in the Claude plugin.
check(plugin.$schema === "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json", "plugin.json: $schema is not the Agent Plugins 1.0.0 schema");
check(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(plugin.name) && plugin.name.length <= 64, "plugin.json: name must be lowercase letters, numbers and single hyphens, at most 64 characters");
check(plugin.name === claude.name, `plugin.json: name "${plugin.name}" differs from the Claude plugin name "${claude.name}"`);
check(/^\d+\.\d+\.\d+$/.test(plugin.version ?? ""), "plugin.json: version must be a semantic version such as 1.0.0");
check(plugin.version === claude.version, `plugin.json: version ${plugin.version} differs from the Claude plugin version ${claude.version}`);
check((plugin.description ?? "").length > 0 && plugin.description.length <= 4000, "plugin.json: description must have 1 to 4000 characters");
check((plugin.keywords ?? []).length <= 25, "plugin.json: at most 25 keywords");

const openai = plugin.extensions?.["com.openai"] ?? {};
const ui = openai.interface ?? {};

// Listing text.
check(ui.displayName && ui.displayName.length <= 30, "interface.displayName must have 1 to 30 characters");
check(!/(mcp|mcp server|plugin)$/i.test((ui.displayName ?? "").trim()), "interface.displayName must not end with MCP, MCP Server or Plugin");
check(ui.shortDescription && ui.shortDescription.length <= 30, "interface.shortDescription must have 1 to 30 characters");
check(ui.longDescription && ui.longDescription.length <= 4000, "interface.longDescription must have 1 to 4000 characters");
check(ui.developerName && ui.developerName.length <= 80, "interface.developerName must have 1 to 80 characters");
check(typeof ui.category === "string" && ui.category.length > 0, "interface.category is required");
check(Array.isArray(ui.capabilities) && ui.capabilities.length <= 20, "interface.capabilities must be a list of at most 20 items");
for (const c of ui.capabilities ?? []) check(c.length <= 120, `interface.capabilities: "${c}" is longer than 120 characters`);
for (const key of ["websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL"]) {
  check(isHttps(ui[key]) && ui[key].length <= 1024, `interface.${key} must be an HTTPS URL of at most 1024 characters`);
}
const prompts = ui.defaultPrompt ?? [];
check(prompts.length <= 3 && new Set(prompts).size === prompts.length, "interface.defaultPrompt must hold at most 3 unique prompts");
for (const p of prompts) check(p.length <= 128 && !p.includes("@"), `interface.defaultPrompt: "${p}" is longer than 128 characters or has an @mention`);

// Icons: square PNG of 48 to 4096 pixels, at most 5 MiB, inside the package.
for (const key of ["logo", "composerIcon"]) {
  const rel = ui[key];
  if (typeof rel !== "string" || !rel.startsWith("./")) {
    errors.push(`interface.${key} must be a ./ path`);
    continue;
  }
  const file = path.join(root, rel);
  if (!existsSync(file)) {
    errors.push(`interface.${key}: ${rel} does not exist`);
    continue;
  }
  const png = readFileSync(file);
  check(png.length <= 5 * 1024 * 1024, `interface.${key}: ${rel} is larger than 5 MiB`);
  if (png.subarray(1, 4).toString() === "PNG") {
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    check(width === height && width >= 48 && width <= 4096, `interface.${key}: ${rel} is ${width} x ${height}, not square between 48 and 4096 pixels`);
  } else {
    errors.push(`interface.${key}: ${rel} is not a PNG; this script checks PNG only`);
  }
}

// Review cases: exactly 5 positive and 3 negative for the first MCP review.
const cases = openai.review?.test_cases ?? {};
check(cases.positive?.length === 5, `review.test_cases.positive has ${cases.positive?.length ?? 0} cases, not 5`);
check(cases.negative?.length === 3, `review.test_cases.negative has ${cases.negative?.length ?? 0} cases, not 3`);
for (const c of cases.positive ?? []) {
  check(c.description && c.prompt && c.tools_triggered && c.expected_behavior, `positive case "${c.description}" needs description, prompt, tools_triggered and expected_behavior`);
}
for (const c of cases.negative ?? []) check(c.description && c.prompt, `negative case "${c.description}" needs description and prompt`);
if (!openai.review?.demo_recording_url) notes.push("review.demo_recording_url is empty. The MCP review needs a demo video: add its URL here or in the dashboard.");
if (!openai.publication?.countries) notes.push("publication.countries is not set. The dashboard keeps its own country list.");

// The MCP server: exactly one, streamable HTTP, OAuth with dynamic client registration.
check(mcp.$schema === "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json", "mcp.json: $schema is not the Agent Plugins 1.0.0 schema");
const servers = Object.entries(mcp.mcpServers ?? {});
check(servers.length === 1, `mcp.json: plugin-level review cases need exactly one server, found ${servers.length}`);
for (const [name, server] of servers) {
  check(server.type === "streamable-http", `mcp.json: ${name}.type must be streamable-http`);
  check(isHttps(server.url), `mcp.json: ${name}.url must be an HTTPS URL`);
  check(!server.headers || Object.keys(server.headers).length === 0, `mcp.json: ${name} must have no headers (no fixed keys or tokens)`);
  const auth = server.extensions?.["com.openai"]?.auth ?? {};
  check(auth.type === "oauth", `mcp.json: ${name} auth.type must be oauth`);
  for (const key of ["authorizationUrl", "tokenUrl", "registrationUrl"]) check(isHttps(auth[key]), `mcp.json: ${name} auth.${key} must be an HTTPS URL`);
  check(auth.client?.mode === "dcr", `mcp.json: ${name} auth.client.mode must be dcr`);
}

// The ZIP must not hold credentials or reviewer notes. They go in the dashboard only.
const packageText = JSON.stringify(plugin) + JSON.stringify(mcp);
check(!/test_credentials|reviewer_instructions|clientSecret|client_secret|password|api[_-]?key/i.test(packageText), "plugin.json or mcp.json holds a credential field or reviewer instructions");
check(!packageText.includes("—"), "plugin.json or mcp.json holds an em dash");

// Skills: skills/<name>/SKILL.md with name and description in the YAML header.
const skillsDir = path.join(root, "skills");
const skills = readdirSync(skillsDir, { withFileTypes: true }).filter((d) => d.isDirectory());
check(skills.length > 0, "skills/ holds no skill");
for (const dir of skills) {
  const file = path.join(skillsDir, dir.name, "SKILL.md");
  if (!existsSync(file)) {
    errors.push(`skills/${dir.name} has no SKILL.md`);
    continue;
  }
  const text = readFileSync(file, "utf8");
  const header = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
  check(new RegExp(`^name: ${dir.name}$`, "m").test(header), `skills/${dir.name}/SKILL.md: the header name must be "${dir.name}"`);
  check(/^description: \S/m.test(header), `skills/${dir.name}/SKILL.md: the header needs a description`);
  check(!/\bclaude\b/i.test(text), `skills/${dir.name}/SKILL.md names Claude; use provider-neutral words`);
}

for (const n of notes) console.log(`note: ${n}`);
if (errors.length > 0) {
  for (const e of errors) console.error(`error: ${e}`);
  console.error(`\n${errors.length} check(s) failed. No ZIP was built.`);
  process.exit(1);
}

// Build. The ZIP root holds plugin.json, mcp.json, skills/, assets/ and LICENSE.
const dist = path.join(root, "dist");
const stage = path.join(dist, "openai-package");
const zipFile = path.join(dist, "hi-engine-openai.zip");
rmSync(stage, { recursive: true, force: true });
rmSync(zipFile, { force: true });
mkdirSync(path.join(stage, "assets"), { recursive: true });
cpSync(path.join(root, "openai/plugin.json"), path.join(stage, "plugin.json"));
cpSync(path.join(root, "openai/mcp.json"), path.join(stage, "mcp.json"));
cpSync(skillsDir, path.join(stage, "skills"), { recursive: true });
cpSync(path.join(root, "LICENSE"), path.join(stage, "LICENSE"));
for (const rel of new Set([ui.logo, ui.composerIcon])) cpSync(path.join(root, rel), path.join(stage, rel));
execFileSync("zip", ["-q", "-r", "-X", zipFile, ".", "-x", "*.DS_Store"], { cwd: stage, stdio: "inherit" });
rmSync(stage, { recursive: true, force: true });

console.log(`Built ${path.relative(root, zipFile)} (${skills.length} skills, ${cases.positive.length} + ${cases.negative.length} review cases).`);
