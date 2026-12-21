# Working in this repo

## Changes reach the original repo only through reviewed pull requests

The original repository, `HeWhoClaimsToBeGoodWithHisTongue/cms` (the `upstream` remote), takes changes only through pull requests, so all work is reviewed. This holds for everyone, including people with write access.

- Commit and push to the fork, `lilhazel92/pioneer_cms` (`origin`).
- Open a pull request from the fork into the original repo's `main`, and leave the review and merge to the reviewer.
- Never push, force-push or create branches on the original repo, never merge its pull requests, and never use `--no-verify` to get around the hook below.

`scripts/git-hooks/pre-push` refuses any push to the original repo. Turn it on in a checkout with `git config core.hooksPath scripts/git-hooks`.
