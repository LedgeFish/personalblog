---
name: deploy-personal-blog
description: Publish this personal blog's edits to GitHub Pages. Use after changing index.html, images/, or images/notes/, or when the user asks to deploy/publish the blog. Runs the checked-in script that syncs note timestamps, commits, pushes, and verifies the live site.
---

# Deploy the personal blog

The public site is https://LedgeFish.github.io/personalblog/ (GitHub repo `LedgeFish/personalblog`, branch `main`). GitHub Pages is configured as "Deploy from a branch"; every push to `main` starts a Pages build automatically. No Pages plugin is needed.

## When to use

- After finishing a content, style, or asset change to this blog, run the deploy by default so the site stays in sync with the workspace.
- When the user explicitly asks to publish, deploy, push, or update the live blog.
- Do not deploy when the user says to only preview, keep the changes local, or not publish yet.

## Deploy

From the repository root (this workspace):

```powershell
node scripts/deploy.mjs -m "feat: describe the blog change"
```

The script checks that the current branch is `main`, fetches `github/main`, runs `images/notes/sync-mtimes.cjs`, stages and commits local changes, pushes `github` then the `origin` mirror (GitCode), and waits for the changed public files to match the hashes served by GitHub Pages. `--no-mirror` skips GitCode. Set `BLOG_DEPLOY_TIMEOUT_MS` if Pages is slower than the four-minute default.

If the script reports a push succeeded but the live-content check timed out, the deployment may still finish: check https://github.com/LedgeFish/personalblog/actions and retry only the verification, not a force push. Never force push.

## Fallback commands

If the script cannot run, do the same by hand from the root: run `node images/notes/sync-mtimes.cjs`, stage only the intended changes, commit, then `git push github main` and optionally `git push origin main`. Verify https://LedgeFish.github.io/personalblog/ and any changed note/asset URL after the Pages run completes.

## Market-plugin note

`dsh-gh-pages-artifacts` is not used: its current 0.1.0 release declares DSH 0.2.x support and is rejected by the installed DSH 0.3.0-rc.4 compatibility check. It publishes standalone artifacts under new hashed paths, not this existing site's root. Do not install it or bypass the compatibility gate without the user's explicit decision.
