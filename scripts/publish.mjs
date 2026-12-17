// Publishes the built library from `dist/hesh/angular-flow` with npm provenance. Run by CI (`npm run release`),
// after `npm run build:lib`. It is safe to run again: a version that is already on npm is skipped.
//
// `changeset publish` is not used because it would publish the source folder, not the Angular build output.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const DIST = 'dist/hesh/angular-flow';
const { name, version } = JSON.parse(readFileSync(`${DIST}/package.json`, 'utf8'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const dryRun = process.argv.includes('--dry-run');
const prerelease = version.includes('-');
// A pre-release goes to `next`, so `npm install @heshorg/angular-flow` keeps giving the last stable version.
const tag = prerelease ? 'next' : 'latest';

const existing = spawnSync(npm, ['view', `${name}@${version}`, 'version'], { encoding: 'utf8', shell: process.platform === 'win32' });
if (existing.status === 0 && existing.stdout.trim() === version) {
  console.log(`${name}@${version} is already on npm, nothing to publish.`);
  process.exit(0);
}

const args = ['publish', DIST, '--access', 'public', '--tag', tag, '--provenance'];
if (dryRun) args.push('--dry-run');
console.log(`npm ${args.join(' ')}`);
execFileSync(npm, args, { stdio: 'inherit', shell: process.platform === 'win32' });

if (!dryRun) {
  // Prints "New tag: ..." lines that changesets/action turns into GitHub releases.
  execFileSync('npx', ['changeset', 'tag'], { stdio: 'inherit', shell: process.platform === 'win32' });
}
