import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/staging-checks.yml'), 'utf8');

test('AUTO-DEPLOY1 staging deploy is gated behind the complete test job and an off switch', () => {
  assert.match(workflow, /deploy-staging:[\s\S]*needs: test/);
  assert.match(workflow, /needs\.test\.result == 'success'/);
  assert.match(workflow, /vars\.STAGING_AUTO_DEPLOY == 'true'/);
  assert.match(workflow, /github\.ref == 'refs\/heads\/claude\/peaceful-maxwell-hw7kjr'/);
});

test('AUTO-DEPLOY2 staging can only target oot-staging and never the live project', () => {
  const deploy = workflow.slice(workflow.indexOf('  deploy-staging:'));
  assert.match(deploy, /STAGING_PROJECT_ID: oot-staging/);
  assert.match(deploy, /--project oot-staging/);
  assert.doesNotMatch(deploy, /outoftimeband-27c19/);
  assert.match(deploy, /config\.projectId !== project/);
});

test('AUTO-DEPLOY3 the site is built before short-lived credentials are created', () => {
  const build = workflow.indexOf('name: Build the staging site before credentials exist');
  const auth = workflow.indexOf('uses: google-github-actions/auth@v3');
  assert.ok(build > 0 && auth > build, 'build must precede Google authentication');
  assert.match(workflow, /permissions:[\s\S]*id-token: write/);
  assert.match(workflow, /actions\/checkout@v7/);
  assert.match(workflow, /actions\/setup-node@v7/);
  assert.match(workflow, /actions\/setup-java@v6/);
});

test('AUTO-DEPLOY4 the exact deployed commit is checked at the staging address', () => {
  assert.match(workflow, /Verify staging serves this commit/);
  assert.match(workflow, /https:\/\/oot-staging\.web\.app\//);
  assert.match(workflow, /name=\\"oot-build\\" content=\\"\$expected\\"/);
});
