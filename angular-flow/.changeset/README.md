# Changesets

Every change that users of `@heshorg/angular-flow` can notice needs a changeset:

```powershell
npm run changeset
```

Pick the bump (`patch`, `minor`, `major`) and write one line for the changelog. Commit the generated file with
your change. When changes reach `main`, the release workflow opens (or updates) a "Version Packages" pull request;
merging it bumps the version, writes `CHANGELOG.md` and publishes the package.

The package is in pre-release mode (`pre.json`, tag `rc`) until the first stable release, so versions are
`1.0.0-rc.0`, `1.0.0-rc.1`, ... and are published on the `next` dist-tag. To go stable:

```powershell
npx changeset pre exit
```

and merge the next "Version Packages" pull request: that publishes `1.0.0` on `latest`.
