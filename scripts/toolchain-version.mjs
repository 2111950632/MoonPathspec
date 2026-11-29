// Parse the compiler line from `moon version --all`, rather than the moon CLI
// date version. A valid SemVer prerelease/build suffix is part of that token.
export function parseCompilerVersion(output) {
  if (typeof output !== 'string') return null;
  const lines = output.split(/\r?\n/).filter(line => /^moonc(?:[ \t]|$)/.test(line));
  if (lines.length !== 1) return null;
  const token = lines[0].match(/^moonc[ \t]+v?([^ \t]+)(?:[ \t]+.*)?$/)?.[1];
  if (!token) return null;
  const match = token.match(/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/);
  if (!match) return null;
  const [major, minor, patch] = match.slice(1, 4).map(Number);
  if (![major, minor, patch].every(Number.isSafeInteger)) return null;
  const prerelease = match[4] ?? null;
  // Numeric prerelease identifiers cannot have leading zeroes (SemVer 2.0.0).
  if (prerelease?.split('.').some(part => /^[0-9]+$/.test(part) && part.length > 1 && part[0] === '0')) return null;
  return { version: token, major, minor, patch, prerelease, build: match[5] ?? null };
}

export function isSupportedCompilerVersion(output) {
  const version = parseCompilerVersion(output);
  if (!version) return false;
  const comparison = version.major !== 0 ? version.major
    : version.minor !== 10 ? version.minor - 10 : version.patch - 22;
  // The minimum remains the stable 0.10.22 release. Later prereleases, such as
  // the official 1.0.0-rc1 compiler, are newer than that minimum.
  return comparison > 0 || comparison === 0 && version.prerelease === null;
}
