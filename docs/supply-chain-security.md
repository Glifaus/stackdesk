# Supply Chain Security

StackDesk uses pnpm as its internal package manager because pnpm 11 gives us useful guardrails against common package-registry attacks. This does not make the npm registry risk disappear, but it reduces the chance that a freshly compromised package or an unexpected install script runs during normal development.

## Current Policy

- Package manager is pinned in `package.json`: `pnpm@11.0.8`.
- Node.js minimum is `>=22.13`, matching the pinned pnpm runtime requirement.
- Dependencies use exact versions, not ranges.
- `pnpm-lock.yaml` is committed; `package-lock.json` is intentionally absent.
- `minimumReleaseAge` is set to `10080` minutes, so new versions must be at least one week old before resolution.
- `minimumReleaseAgeStrict` is enabled; StackDesk fails instead of silently falling back to a too-new version.
- `minimumReleaseAgeIgnoreMissingTime` is disabled; registries without publish-time metadata fail closed.
- `blockExoticSubdeps` is enabled; transitive git/tarball dependencies are blocked.
- `strictDepBuilds` is enabled and `allowBuilds` is empty; dependency install scripts are not approved by default.
- `dangerouslyAllowAllBuilds` is explicitly disabled.
- `trustPolicy` is set to `no-downgrade`.
- CI installs pnpm with `pnpm/action-setup` pinned to a commit SHA.
- CI does not use `pull_request_target`, npm publish tokens, or `id-token: write`.

## Why This Exists

Recent package-registry incidents showed that malicious releases can be published briefly and still affect installs during that window. StackDesk therefore treats dependency updates as product changes: slow them down, pin them, review them, and let the harness reject unsafe defaults.

pnpm's own supply-chain guidance recommends blocking risky postinstall scripts, preventing exotic transitive dependencies, delaying dependency updates, enforcing trust policy and committing a lockfile.

References:

- pnpm supply-chain guidance: `https://pnpm.io/supply-chain-security`
- pnpm settings: `https://pnpm.io/settings`
- pnpm approve-builds: `https://pnpm.io/cli/approve-builds`

## Adding Or Updating Dependencies

Use explicit versions:

```sh
pnpm add yaml@2.8.4
pnpm install --frozen-lockfile
pnpm run verify
```

If a dependency needs a build script, do not approve it casually. First confirm why the script is necessary, inspect the package, record the reason in the pull request, and update the supply-chain checker intentionally. The default policy rejects `allowBuilds: true` entries.

Do not add:

- dependency ranges such as `^1.2.3` or `~1.2.3`
- direct tarball URLs
- git dependencies
- `preinstall`, `install`, `postinstall`, `prepare` or publish lifecycle scripts in StackDesk itself
- npm publish tokens in CI

## Harness Enforcement

`pnpm run supply-chain:check` validates the policy and is included in `pnpm run verify`.

The check fails if:

- the package manager is not pinned to pnpm 11
- dependency versions are not exact
- `package-lock.json` appears
- `pnpm-lock.yaml` is missing
- pnpm supply-chain settings are weakened
- GitHub Actions uses high-risk npm publishing or PR trigger patterns
- GitHub Actions runs the safety scan after the verify step
