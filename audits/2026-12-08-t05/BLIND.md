# What the legs read

The legs ran in a separate tree, not in this repository. The provenance block in `AUDIT.md`
names that tree's commit. This file ties it to the reviewed source.

- reviewed commit (this repository): `787c39c7cfa21842a9b249f64f3e5f5b728cc45a`
- blind tree commit: `42513778836ff8bd0c38447d47bd8f735539c99e`
- built by `scripts/audit-blind.sh` with `git show 787c39c7cfa2:<path>` for every file below, so no
  uncommitted byte of the project is in it. `lib/` is copied from the checkout, each
  dependency without its own `.git`, and holds no project file; nothing in the tree is a link.
- every model ran under `scripts/audit-sandbox.sh` (bubblewrap 0.13.1): this tree read-write; the skill,
  the CLIs, `/usr`, `/etc` and `/nix` read-only; an empty home holding only credentials; and an
  environment cleared to `PATH`, `HOME` and the locale. Nothing else of the machine was mounted,
  which the probe asserted from inside before the run.

sha256 of every scoped file, `LC_ALL=C` sorted, read from the reviewed commit:

```
ad6b32c3ed0c32fa8f441e8f6042cd9aae36368c706df035b8e53c70916c34d8  scripts/forge/Deploy.s.sol
fecbff608909333aa0b29de3137e937c7c0dab4c8d79233276aef57afb7daf8e  scripts/forge/DeployApp.s.sol
3bb8981555872f855fab4775c1a3b7349fd9b1882d4197cd485351df9f463a1c  src/App.sol
654516271070364a6b49d38c63d1fc37a82f75cd3cfe5b0ade12022d8b7ceeb1  src/Drop.sol
```

The same list, read from the files in the blind tree:

```
ad6b32c3ed0c32fa8f441e8f6042cd9aae36368c706df035b8e53c70916c34d8  scripts/forge/Deploy.s.sol
fecbff608909333aa0b29de3137e937c7c0dab4c8d79233276aef57afb7daf8e  scripts/forge/DeployApp.s.sol
3bb8981555872f855fab4775c1a3b7349fd9b1882d4197cd485351df9f463a1c  src/App.sol
654516271070364a6b49d38c63d1fc37a82f75cd3cfe5b0ade12022d8b7ceeb1  src/Drop.sol
```

Every file in the blind tree before the run (`git ls-files`), with the copied
dependencies under `lib/` counted rather than listed:

```
.gitignore
audits/SCOPE
audits/SKILL_PIN
audits/prompts/leg.md
audits/prompts/rollup.md
foundry.toml
scripts/audit.sh
scripts/forge/Deploy.s.sol
scripts/forge/DeployApp.s.sol
src/App.sol
src/Drop.sol
lib/  (472 files, 9.8M)
```
