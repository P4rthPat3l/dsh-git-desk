import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { realpath, writeFile } from 'node:fs/promises';
import { gitOk, runGit, runtimeFor, skip, tempRoot } from './git-fixture.mjs';
import { branches, deleteBranch } from '../dist/host/lib/git.js';

/**
 * Create one repository with a merged branch, an unmerged branch, a branch
 * held by a linked worktree, and a remote-tracking ref.
 * @param {object} t the test context.
 * @returns {Promise<object>} the repository, runtime, and worktree path.
 */
async function setup(t) {
  const { root, home } = await tempRoot(t);
  const repo = path.join(root, 'repo');
  await gitOk(root, ['init', '-q', '-b', 'main', repo], home);
  await writeFile(path.join(repo, 'a.txt'), 'a\n');
  await gitOk(repo, ['add', '-A'], home);
  await gitOk(repo, ['commit', '-q', '-m', 'base'], home);
  await gitOk(repo, ['branch', 'merged'], home);
  await gitOk(repo, ['checkout', '-qb', 'unmerged'], home);
  await writeFile(path.join(repo, 'b.txt'), 'b\n');
  await gitOk(repo, ['add', '-A'], home);
  await gitOk(repo, ['commit', '-q', '-m', 'unmerged work'], home);
  await gitOk(repo, ['checkout', '-q', 'main'], home);
  await gitOk(repo, ['branch', 'held'], home);
  const worktree = path.join(root, 'held-wt');
  await gitOk(repo, ['worktree', 'add', '-q', worktree, 'held'], home);
  await gitOk(repo, ['update-ref', 'refs/remotes/origin/main', 'HEAD'], home);
  return { root, home, repo, worktree, runtime: runtimeFor(home) };
}

/**
 * List the local branch names.
 * @param {object} runtime the fixture runtime.
 * @param {string} repo the repository root.
 * @returns {Promise<string[]>} the names.
 */
async function localNames(runtime, repo) {
  const list = await branches(runtime, repo);
  return list.branches.filter((item) => !item.remote).map((item) => item.name);
}

test('AC-136: deleting a merged branch removes it and returns fresh status', { skip }, async (t) => {
  const fixture = await setup(t);
  const result = await deleteBranch(fixture.runtime, fixture.repo, {
    branch: 'merged',
    force: false,
    confirm: true,
  });
  assert.equal(result.status.branch.name, 'main');
  assert.match(result.output, /Deleted branch merged/);
  assert.equal((await localNames(fixture.runtime, fixture.repo)).includes('merged'), false, 'the branch is gone');
});

test('AC-137: an unmerged branch is refused without force and deleted with it', { skip }, async (t) => {
  const fixture = await setup(t);
  await assert.rejects(
    () => deleteBranch(fixture.runtime, fixture.repo, { branch: 'unmerged', force: false, confirm: true }),
    { code: 'git/branch-unmerged' },
  );
  assert.equal(
    (await localNames(fixture.runtime, fixture.repo)).includes('unmerged'),
    true,
    'the refused branch stays',
  );

  await deleteBranch(fixture.runtime, fixture.repo, { branch: 'unmerged', force: true, confirm: true });
  assert.equal(
    (await localNames(fixture.runtime, fixture.repo)).includes('unmerged'),
    false,
    'the forced branch is gone',
  );
});

test('AC-138: delete needs confirmation and refuses the current, missing, remote, and held branches', { skip }, async (t) => {
  const fixture = await setup(t);
  const before = await localNames(fixture.runtime, fixture.repo);
  await assert.rejects(
    () => deleteBranch(fixture.runtime, fixture.repo, { branch: 'merged', force: false, confirm: false }),
    { code: 'git/confirm-required' },
  );
  await assert.rejects(
    () => deleteBranch(fixture.runtime, fixture.repo, { branch: 'main', force: false, confirm: true }),
    { code: 'git/branch-invalid' },
  );
  await assert.rejects(
    () => deleteBranch(fixture.runtime, fixture.repo, { branch: 'missing', force: false, confirm: true }),
    { code: 'git/branch-invalid' },
  );
  await assert.rejects(
    () => deleteBranch(fixture.runtime, fixture.repo, { branch: 'origin/main', force: false, confirm: true }),
    { code: 'git/branch-invalid' },
  );
  const held = await realpath(fixture.worktree);
  await assert.rejects(
    () => deleteBranch(fixture.runtime, fixture.repo, { branch: 'held', force: false, confirm: true }),
    (error) => error.code === 'git/branch-in-worktree' && error.details.path === held,
  );
  assert.deepEqual(await localNames(fixture.runtime, fixture.repo), before, 'every refusal leaves the branches alone');
});

test('AC-139: a merge in progress refuses a branch delete', { skip }, async (t) => {
  const fixture = await setup(t);
  await gitOk(fixture.repo, ['checkout', '-qb', 'side'], fixture.home);
  await writeFile(path.join(fixture.repo, 'a.txt'), 'side\n');
  await gitOk(fixture.repo, ['commit', '-qam', 'side'], fixture.home);
  await gitOk(fixture.repo, ['checkout', '-q', 'main'], fixture.home);
  await writeFile(path.join(fixture.repo, 'a.txt'), 'main\n');
  await gitOk(fixture.repo, ['commit', '-qam', 'main'], fixture.home);
  const merged = await runGit(fixture.repo, ['merge', 'side'], fixture.home);
  assert.notEqual(merged.code, 0, 'the merge stops on the conflict');

  await assert.rejects(
    () => deleteBranch(fixture.runtime, fixture.repo, { branch: 'merged', force: false, confirm: true }),
    { code: 'git/operation-in-progress' },
  );
  assert.equal(
    (await localNames(fixture.runtime, fixture.repo)).includes('merged'),
    true,
    'the branch stays while the merge runs',
  );
  await gitOk(fixture.repo, ['merge', '--abort'], fixture.home);
});
