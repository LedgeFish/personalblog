#!/usr/bin/env node
// Deploy this static blog: sync note mtimes, commit, push to GitHub Pages, mirror to GitCode, verify live files.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = (process.env.BLOG_SITE_URL || 'https://LedgeFish.github.io/personalblog/').replace(/\/?$/, '/');
const TIMEOUT = Number(process.env.BLOG_DEPLOY_TIMEOUT_MS) || 240_000;
const PUBLIC_EXT = new Set(['.html', '.htm', '.css', '.js', '.mjs', '.json', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.xml', '.txt', '.woff', '.woff2']);
const args = process.argv.slice(2);

function usage() {
  console.log('用法：node scripts/deploy.mjs [-m "提交信息"] [--no-mirror]\n' +
    '  先运行 images/notes/sync-mtimes.cjs，再提交本地改动并推送 github/main，最后按线上内容验证变更。\n' +
    '  --no-mirror                    只推 GitHub，不镜像到 origin（GitCode）。\n' +
    '  BLOG_DEPLOY_TIMEOUT_MS=300000  覆盖等待上线的时间（毫秒）。');
}
if (args.includes('--help') || args.includes('-h')) { usage(); process.exit(0); }

let message = '';
let useMirror = true;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '-m' || args[i] === '--message') {
    message = args[++i] || '';
    if (!message.trim()) throw new Error('-m 需要一个非空提交信息');
  } else if (args[i] === '--no-mirror') {
    useMirror = false;
  } else {
    throw new Error('未知参数：' + args[i] + '（用 --help 查看用法）');
  }
}

function git(gitArgs, allowed = [0]) {
  const r = spawnSync('git', gitArgs, { cwd: ROOT, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  if (r.error) throw r.error;
  if (!allowed.includes(r.status)) {
    if (r.stderr) process.stderr.write(r.stderr);
    if (r.stdout) process.stderr.write(r.stdout);
    throw new Error('git ' + gitArgs.join(' ') + ' 失败（退出码 ' + r.status + '）');
  }
  return r;
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const isPublic = (file) => {
  if (file.split('/').some((part) => part.startsWith('.'))) return false;
  if (file.startsWith('scripts/') || file === 'images/notes/sync-mtimes.cjs') return false;
  return PUBLIC_EXT.has(path.extname(file).toLowerCase());
};
const pageUrl = (file) => (file === 'index.html' ? SITE : new URL(file, SITE).href);

async function matches(check) {
  try {
    const url = new URL(check.url);
    url.searchParams.set('_deploy', Date.now().toString(36));
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(15_000),
      headers: { 'user-agent': 'personalblog-deploy-verify', 'cache-control': 'no-cache' },
    });
    if (check.deleted) return res.status === 404 || res.status === 410;
    if (!res.ok) return false;
    return sha256(Buffer.from(await res.arrayBuffer())) === check.hash;
  } catch {
    return false;
  }
}

async function main() {
  const branch = git(['symbolic-ref', '--short', 'HEAD']).stdout.trim();
  if (branch !== 'main') throw new Error('当前分支是 ' + branch + '，只能在 main 上部署。');
  if (git(['diff', '--name-only', '--diff-filter=U']).stdout.trim()) throw new Error('存在未解决的合并冲突，请先解决。');

  console.log('1/4 获取 github/main…');
  git(['fetch', '--quiet', 'github', 'main']);
  const old = git(['rev-parse', 'FETCH_HEAD']).stdout.trim();
  if (git(['merge-base', '--is-ancestor', old, 'HEAD'], [0, 1]).status !== 0) {
    throw new Error('本地 main 与 github/main 分叉或落后。请先 git pull --rebase github main，再重试。');
  }

  console.log('2/4 同步随笔时间…');
  const sync = spawnSync(process.execPath, [path.join(ROOT, 'images', 'notes', 'sync-mtimes.cjs')], { cwd: ROOT, stdio: 'inherit' });
  if (sync.error) throw sync.error;
  if (sync.status !== 0) throw new Error('images/notes/sync-mtimes.cjs 失败。');
  git(['add', '-A']);

  console.log('3/4 提交并推送…');
  if (git(['diff', '--cached', '--quiet'], [0, 1]).status === 1) {
    const commitMessage = message || 'deploy: update blog ' + new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
    console.log('  提交：' + commitMessage);
    git(['commit', '-m', commitMessage]);
  } else {
    console.log('  没有新的本地改动需要提交。');
  }
  const now = git(['rev-parse', 'HEAD']).stdout.trim();
  if (now === old) {
    console.log('已是最新，没有需要部署的提交。\n' + SITE);
    return;
  }
  const changed = git(['diff', '--name-only', '-z', old, now]).stdout.split('\0').filter(Boolean);
  const deleted = new Set(git(['diff', '--name-only', '--diff-filter=D', '-z', old, now]).stdout.split('\0').filter(Boolean));

  git(['push', 'github', 'main']);
  console.log('  GitHub 已接收；Pages 已开始自动构建。');

  let mirrorError = null;
  if (useMirror) {
    const remotes = git(['remote']).stdout.split(/\r?\n/).filter(Boolean);
    if (remotes.includes('origin')) {
      try {
        git(['push', 'origin', 'main']);
        console.log('  GitCode 镜像已同步。');
      } catch (error) {
        mirrorError = error.message;
        console.error('  ! GitCode 镜像推送失败：' + mirrorError);
      }
    }
  }

  const checks = [];
  for (const file of changed) {
    if (!isPublic(file)) continue;
    if (deleted.has(file)) checks.push({ file, url: pageUrl(file), deleted: true });
    else checks.push({ file, url: pageUrl(file), hash: sha256(await readFile(path.join(ROOT, file))) });
  }
  if (checks.length === 0) {
    console.log('4/4 本次只改动了非网页文件，没有可比的页面内容；请查看 Actions 确认构建：https://github.com/LedgeFish/personalblog/actions');
    if (mirrorError) throw new Error('GitHub 已推送，但 GitCode 镜像失败：' + mirrorError);
    return;
  }

  console.log('4/4 等待 Pages 上线 ' + checks.length + ' 个变更文件（最多 ' + Math.round(TIMEOUT / 1000) + ' 秒）…');
  const started = Date.now();
  let lastLog = 0;
  for (;;) {
    let pending = [];
    for (const check of checks) if (!(await matches(check))) pending.push(check);
    if (pending.length === 0) {
      console.log('✓ 已上线：' + SITE);
      break;
    }
    if (Date.now() - started > TIMEOUT) {
      throw new Error('已推送，但 ' + Math.round(TIMEOUT / 1000) + ' 秒内仍有 ' + pending.length + ' 个文件未更新：' +
        pending.map((x) => x.file).join(', ') + '。请稍后看 https://github.com/LedgeFish/personalblog/actions');
    }
    if (!lastLog || Date.now() - lastLog >= 15_000) {
      console.log('  等待中 (' + Math.round((Date.now() - started) / 1000) + 's)：' + pending.length + '/' + checks.length + ' 个文件尚未更新');
      lastLog = Date.now();
    }
    await new Promise((resolve) => setTimeout(resolve, 4000));
  }
  if (mirrorError) throw new Error('GitHub 已更新并验证，但 GitCode 镜像失败：' + mirrorError);
}

main().catch((error) => {
  console.error('\n✗ ' + (error && error.message ? error.message : String(error)));
  process.exitCode = 1;
});
