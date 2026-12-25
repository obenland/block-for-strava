# AGENTS.md

This file provides guidance to coding agents (Claude Code, Codex, etc.) when working with code in this repository.

## What this is

Block for Strava is a WordPress.org plugin with one dynamic block, `block-for-strava/embed`, that embeds Strava activities, routes and segments. All PHP lives in `block-for-strava.php` as plain functions. The editor code in `src/` is TypeScript and is compiled into `build/`, which is not committed.

The default branch is `trunk`. `README.md` is also the WordPress.org readme, so keep its header lines and section headings in that format.

## Commands

Use the Node version in `.nvmrc` (26).

```bash
composer install
npm ci
npm run build          # required before the plugin or the PHP tests work
npm run dev            # rebuild on change

# These run without Docker
composer lint          # same PHPCS rules as CI; composer lint:fix to autofix
npm run lint:js
npm run lint:css
npm run check-types
npm run test:unit:js
npm run test:unit:js -- tests/js/edit.test.tsx

# Development site on port 8888, used by the e2e tests
npm run start
npm run test:e2e:install
npm run test:e2e

# Separate site on port 8889, used by PHPUnit
npm run start:tests
npm run test:php
npm run test:php:multisite
```

- `npm run lint` can’t pass at the moment: `lint:md` rejects the WordPress.org format of `README.md` and the one-line `CLAUDE.md`. CI doesn’t run `lint:md`.
- `npm run lint:php` needs the running development site. `composer lint` doesn’t.
- Both sites also work from a git worktree. If a port is taken, set `WP_ENV_PORT` for the start command and for `npm run test:e2e`.
- `npm run build` passes `--no-output-environment-has-own` to webpack, so that the editor script doesn’t need `Object.hasOwn()`. Browsers from before 2022 lack it, and the block wouldn’t load there.
- `npm run test:unit:js:coverage` fails below 100% coverage of `src/`, and `npm run test:php:coverage` below 100% of the PHP files. The latter needs `npm run start:tests -- --xdebug=coverage`. Both are required checks.
- Tests live in `tests/php/tests/`, `tests/js/` and `tests/e2e/`. The PHP tests fake Strava’s responses through the `pre_http_request` filter. The e2e tests don’t depend on Strava: their browser only reaches the local site, and tests that need an answer from Strava store it in the plugin’s transients.
- The e2e tests run in three workers at once, each with its own user, whose posts are deleted with it. A test must not change anything that the others see, such as options. Don’t call `wp-env run` in them: parallel calls break the file in which wp-env remembers the site. To watch the tests with `--headed`, add `--workers=1`, because visible browsers share the clipboard.
- CI runs PHPUnit on PHP 8.1 and 8.4 with the latest WordPress, on PHP 8.1 with 6.6, and on PHP 8.4 with WordPress trunk.
- The required checks run on every PR. Don’t add `paths:` filters under `pull_request` in their workflows: a required check that never starts never reports, and the PR can’t be merged. That kept Dependabot’s update to `actions/cache` open for six months.
- Actions in `.github/workflows/` are pinned to a full commit, with the version in a comment; Dependabot updates both. A tag can be moved to other code, and some of these steps see the WordPress.org password.

## How it works

**Rendering.** The block saves only its attributes (`save` returns `null`). On each page view, `block_for_strava_render_block()` turns the URL into a type and ID and prints an iframe pointing at `strava-embeds.com`. It returns an empty string for URLs it doesn’t recognize. The plugin loads no scripts or styles on the front end.

**Short links.** `strava.app.link` URLs are resolved on the server during rendering, following redirects one hop at a time. Results are cached in a transient for a day, failures for five minutes (stored as `0`). Every hop is checked against a host allowlist and fetched with `wp_safe_remote_head()`. Keep both, because the URL comes from post content. The editor shows a notice instead of a preview for these links.

**Share tokens.** Private activities only embed with a share token, which Strava includes in its share-dialog code and nowhere else. `src/snippet-transform.ts` is the only place that fills `stravaEmbedToken`. It keeps tokens for routes and segments too, and the editor preview and the PHP output both pass them on. A token belongs to one activity, route or segment, so the editor clears it when the URL changes to a different one. When a pasted activity URL has no token, the editor asks the REST route `block-for-strava/v1/embed-status` and shows a notice if Strava answers 403.

**Ways into the block.** `src/paragraph-transform.ts` and `src/embed-transform.ts` add toolbar transforms. The latter also watches the editor and replaces `core/embed` blocks that hold a Strava URL. It leaves blocks that were there when the post loaded alone, so that opening a post doesn’t change it.

## Keep in sync

- **Embed URL:** `buildEmbedUrl()` in `src/edit.tsx` and `block_for_strava_route_params_from_attrs()` plus `block_for_strava_render_block()` in PHP must produce the same URL for the same attributes.
- **Route options:** a new option or value needs changes in `src/block.json`, the constants and inspector in `src/edit.tsx`, the PHP allowlists, and `tests/js/block-json-consistency.test.ts`.
- **URL matching:** `src/strava-url-patterns.ts` and `block_for_strava_parse_url()` / `block_for_strava_is_allowed_url()` must accept the same URLs.
- **Title, description and icon:** `src/index.tsx` repeats them from `src/block.json`. The Block Directory reads the static file, while the editor needs translatable strings and a React icon.

## Must stay stable

Saved posts contain the block name and its attributes: `url`, `caption`, `stravaEmbedToken` and the `stravaRoute*` options, plus `align`, `anchor` and margin from block supports. Renaming one, or removing an accepted value, breaks or changes existing embeds. Themes may style the `wp-block-embed*` and `strava-embed-iframe` classes in the output, so keep those too.

## Release and WordPress.org sync

- **Releasing:** set the same version in the plugin header, `BLOCK_FOR_STRAVA_VERSION`, `src/block.json`, `package.json` and `Stable tag` in `README.md`, and add a changelog entry. Then push a tag with the bare version number (`1.0.0`). `deploy.yml` builds the plugin, attaches a zip to the GitHub release and publishes to WordPress.org. It skips publishing if that version already exists there.
- **Readme and assets:** a push to `trunk` that changes `Tested up to` or `.wordpress-org/` (banners, screenshots and the live preview’s blueprint) goes live right away, for the released version too. Other `README.md` changes go out with the next release. Nothing is synced while `Stable tag` names a version that isn’t on WordPress.org yet, so push the release tag right after merging a version bump.
- **Tested up to:** `update-tested-up-to.yml` checks for a new WordPress version every Friday, runs the PHP and JS unit tests and the e2e tests against it, then opens and merges its own PR.
- **What ships:** everything not listed in `.distignore`, for both the zip and WordPress.org. Add new development files there.
