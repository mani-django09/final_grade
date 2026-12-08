// Build, prerender and upload to the VPS.
//
//   npm run deploy              build and release
//   npm run deploy -- --dry-run build only, server untouched
//
// Server settings come from .env.deploy (not committed), see
// .env.deploy.example.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { build as esbuild } from "esbuild";
import { build as viteBuild } from "vite";
import { prerender } from "./prerender.mjs";

const root = path.resolve(import.meta.dirname, "..");
process.chdir(root);

const dryRun = process.argv.includes("--dry-run");
if (fs.existsSync(".env.deploy")) process.loadEnvFile(".env.deploy");
const { DEPLOY_HOST, DEPLOY_KEY, DEPLOY_PATH, DEPLOY_SERVICE, DEPLOY_PORT } = process.env;
if (!dryRun && !(DEPLOY_HOST && DEPLOY_PATH && DEPLOY_SERVICE && DEPLOY_PORT)) {
  console.error("Missing settings. Copy .env.deploy.example to .env.deploy and fill it in.");
  process.exit(1);
}

await viteBuild();
await esbuild({
  entryPoints: ["server/_core/index.ts"],
  platform: "node",
  packages: "external",
  bundle: true,
  format: "esm",
  outdir: "dist",
});
await prerender();

if (dryRun) {
  console.log("Dry run: built into dist/, nothing uploaded.");
  process.exit(0);
}

// Runs on the server with the new dist/ as a tar stream on stdin. Files are
// copied over the old ones, so earlier hashed assets stay available to
// visitors who already have a page open. node_modules is not touched.
const remote = `
set -eu
cd '${DEPLOY_PATH}'
owner=$(stat -c %U:%G dist)
mkdir -p /root/backups
backup=/root/backups/${DEPLOY_SERVICE}-dist-$(date +%Y%m%d-%H%M%S).tar.gz
tar -czf "$backup" dist
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
tar -C "$stage" -xf -
healthy() {
  systemctl restart '${DEPLOY_SERVICE}' &&
  curl -fsS --retry 15 --retry-connrefused --retry-delay 1 -o /dev/null http://localhost:${DEPLOY_PORT}/
}
cp -r "$stage"/. dist/
chown -R "$owner" dist
chmod -R a+rX dist
if healthy; then
  echo "Deployed. Backup: $backup"
else
  echo "New build failed to start, restoring $backup" >&2
  tar -xzf "$backup"
  healthy || echo "Restore did not start either: check journalctl -u ${DEPLOY_SERVICE}" >&2
  exit 1
fi
`;

const keyArgs = DEPLOY_KEY
  ? ["-i", DEPLOY_KEY.replace(/^~/, os.homedir()), "-o", "IdentitiesOnly=yes"]
  : [];
const tar = spawn("tar", ["-C", "dist", "-cf", "-", "."], {
  stdio: ["ignore", "pipe", "inherit"],
});
const ssh = spawn("ssh", [...keyArgs, "-o", "BatchMode=yes", DEPLOY_HOST, remote.replace(/\r/g, "")], {
  stdio: ["pipe", "inherit", "inherit"],
});
tar.stdout.pipe(ssh.stdin);
const exit = child => new Promise(resolve => child.on("close", resolve));
const [tarCode, sshCode] = await Promise.all([exit(tar), exit(ssh)]);
process.exit(tarCode || sshCode ? 1 : 0);
