// Used only by `playwright merge-reports` in CI. The shards record their absolute test folder, and the visual job runs
// in a container where the checkout lives under another path, so the merge needs the test folder stated explicitly.
export default {
  testDir: 'e2e/specs',
};
