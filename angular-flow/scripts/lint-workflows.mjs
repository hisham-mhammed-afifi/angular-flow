// A small structural check of `.github/workflows/*.yml`, for machines without `actionlint`.
// It parses the YAML and checks the things that break a workflow before it even starts:
// `on`, `jobs.<id>.runs-on` (or `uses`), every step has `uses` or `run`, `needs` point to real jobs,
// and third-party actions are pinned to a version. CI also runs the real actionlint (see ci.yml).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

// The workflows live at the repository root, one level above this package folder.
const DIR = '../.github/workflows';
const errors = [];

for (const file of readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f))) {
  const path = join(DIR, file);
  const fail = (message) => errors.push(`${path}: ${message}`);
  let doc;
  try {
    doc = parse(readFileSync(path, 'utf8'));
  } catch (error) {
    fail(`invalid YAML: ${error.message}`);
    continue;
  }
  if (!doc || typeof doc !== 'object') {
    fail('empty workflow');
    continue;
  }
  // YAML 1.1 turns `on` into `true` in some parsers; `yaml` keeps the string, but accept both.
  if (!('on' in doc) && !(true in doc)) fail('missing `on`');
  if (!doc.jobs || typeof doc.jobs !== 'object') {
    fail('missing `jobs`');
    continue;
  }
  const ids = Object.keys(doc.jobs);
  for (const [id, job] of Object.entries(doc.jobs)) {
    if (!job['runs-on'] && !job.uses) fail(`job ${id} has no runs-on`);
    for (const need of [job.needs ?? []].flat()) if (!ids.includes(need)) fail(`job ${id} needs unknown job ${need}`);
    if (!job.uses && (!Array.isArray(job.steps) || job.steps.length === 0)) fail(`job ${id} has no steps`);
    for (const [index, step] of (job.steps ?? []).entries()) {
      const where = `job ${id}, step ${index + 1}`;
      if (!step.uses && !step.run) fail(`${where} has neither uses nor run`);
      if (step.uses && !step.uses.startsWith('./') && !/@[\w.-]+$/.test(step.uses)) fail(`${where}: ${step.uses} is not pinned`);
    }
  }
  console.log(`ok   ${path} (${ids.length} job${ids.length === 1 ? '' : 's'}: ${ids.join(', ')})`);
}

if (errors.length) {
  console.error(errors.map((e) => `FAIL ${e}`).join('\n'));
  process.exit(1);
}
