# Publish To GitHub

The local repository is ready. GitHub publishing is blocked until authentication is refreshed.

Current local state:

- repository path: `/Users/glifaus/Code/dev-workspace-portal`
- base branch: `main`
- planning branch: `productization-plan`

## Authenticate

```sh
gh auth login -h github.com
```

## Create Repository

Private first:

```sh
git switch main
gh repo create dev-workspace-portal --private --source=. --remote=origin --push
git push -u origin productization-plan
git switch productization-plan
```

Public/open-source:

```sh
git switch main
gh repo create dev-workspace-portal --public --source=. --remote=origin --push
git push -u origin productization-plan
git switch productization-plan
```

## Create GitHub Project Board

After the repository exists:

1. Create a GitHub Project named `Dev Workspace Portal`.
2. Add board columns from `docs/github-project-plan.md`.
3. Create labels from `docs/github-project-plan.md`.
4. Create milestones `M0` to `M5`.
5. Convert the issue list into GitHub issues.

Recommended first milestone to execute:

- `M1: Generic Workspace`
