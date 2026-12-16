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
const { DEPLOY_HOST, DEPLOY_KEY, DEPLOY_PATH, DEPLOY_SERVICE, DEPLOY_PORT, ADMIN_PASSWORD } = process.env;
// systemd treats % and \ specially, and quotes would end the value early.
if (ADMIN_PASSWORD && (/[%\\"'\n]/.test(ADMIN_PASSWORD) || ADMIN_PASSWORD.length < 6)) {
  console.error("ADMIN_PASSWORD in .env.deploy must be 6+ characters with no % \\ \" ' characters.");
  process.exit(1);
}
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

// Puts ADMIN_PASSWORD from .env.deploy into a systemd drop-in for the
// service, so the /admin dashboard unlocks. Sent base64-encoded so no shell
// quoting can break it; the file is only rewritten when the value changes.
function adminPasswordStep() {
  if (!ADMIN_PASSWORD) return "";
  const b64 = Buffer.from(ADMIN_PASSWORD).toString("base64");
  const conf = `/etc/systemd/system/${DEPLOY_SERVICE}.service.d/admin.conf`;
  return `
pw=$(printf %s '${b64}' | base64 -d)
mkdir -p '${conf.replace(/\/admin\.conf$/, "")}'
new=$(printf '[Service]\\nEnvironment="ADMIN_PASSWORD=%s"' "$pw")
if [ ! -f '${conf}' ] || [ "$(cat '${conf}')" != "$new" ]; then
  printf '%s\\n' "$new" > '${conf}'
  chmod 600 '${conf}'
  systemctl daemon-reload
  echo "Admin password set on the server."
fi
unset pw new`;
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
${adminPasswordStep()}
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
