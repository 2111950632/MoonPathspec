# Git pathspec compatibility target

## Completion target and version references

The completion target is the **complete public pathspec syntax and matching
semantics of Git 2.43.0 and Git 2.56.0** over caller-supplied UTF-8,
repository-relative candidate files and typed attributes. GPP-1 describes the
historical 0.1.x implementation only. It is not the completion target for the
current work, and a new restricted profile must not replace the public target.

The public references and fixed implementation references are:

| Version | Syntax and global settings | Semantic reference |
| --- | --- | --- |
| Git 2.43.0 | [glossary](https://github.com/git/git/blob/v2.43.0/Documentation/glossary-content.txt#def_pathspec), [git options](https://github.com/git/git/blob/v2.43.0/Documentation/git.txt) | [pathspec.c](https://github.com/git/git/blob/v2.43.0/pathspec.c), [dir.c](https://github.com/git/git/blob/v2.43.0/dir.c), [wildmatch.c](https://github.com/git/git/blob/v2.43.0/wildmatch.c), [parse.c](https://github.com/git/git/blob/v2.43.0/parse.c) |
| Git 2.56.0 | [glossary](https://github.com/git/git/blob/v2.56.0/Documentation/glossary-content.adoc#def_pathspec), [git options](https://github.com/git/git/blob/v2.56.0/Documentation/git.adoc) | [pathspec.c](https://github.com/git/git/blob/v2.56.0/pathspec.c), [dir.c](https://github.com/git/git/blob/v2.56.0/dir.c), [wildmatch.c](https://github.com/git/git/blob/v2.56.0/wildmatch.c), [parse.c](https://github.com/git/git/blob/v2.56.0/parse.c) |

Sources establish intended semantics, not that the current implementation has
passed every case. Where glossary shorthand and observed matching behavior
differ, retain the concrete fixed-version result in independent differential
tests. Do not substitute intuitive shell matching, a generic regular-expression
engine, or a stricter grammar.

## Input model and external responsibilities

The library receives candidate file paths, a current-directory prefix, patterns
and an optional attribute callback. Candidate order is preserved. The core owns
parsing, matching, prefix/mode handling, attribute predicates, resource accounting,
selection and explanations.

The caller owns candidate discovery, conversion of physical paths to repository
paths, Git index/tree/worktree membership, symlink discovery, filesystem casing,
submodule enumeration, and attribute-file parsing and inheritance. A Git command
adapter must supply that command's candidate set and worktree-derived attribute
states. This separation does not exclude valid pattern syntax from the target.

The String API represents UTF-8 paths, not arbitrary non-UTF-8 filename bytes; a
future byte API is a separate representation concern. That boundary is not
permission to reject backslash escapes or literal wildcard characters in UTF-8
inputs. Candidates are canonical relative file paths using `/`; duplicate,
empty, NUL, absolute and `.`/`..` candidate components fail validation.

## Required matching semantics

| Area | Target behavior |
| --- | --- |
| Raw path matching | Retain Git's exact-name and descendant comparison before wildcard evaluation. A raw name containing `[`, `*` or `?` can match itself as well as another name through wildcards. |
| Default wildcards | Default `*` and `?` may consume directory separators. Current-directory preprocessing and path scope follow pathspec, not gitignore rules. |
| Glob magic | Ordinary wildcard tokens do not consume `/`. Recursive star components, zero-directory `**/`, trailing `/**`, repeated stars and escaped separators follow the fixed Git matcher behavior. |
| Literal lead-in and recursion | Git compares the fixed literal lead-in before matching the wildcard substring. In glob mode `x**/b` selects `xb` and `x/a/b`; an escaped, class or question-mark leader does not create the same substring boundary. Explicit `prefix:N`, exclusions and global modes retain their measured distinctions. |
| Escapes | Backslash quotes the following byte during wildcard matching, including literal `[ ] ? *` mixed with active wildcards. An escape after a star is not a reason to reject the pattern. Literal magic instead treats the whole body literally. |
| Character classes | Byte sets, negation, ranges, escaped members and C-locale POSIX classes follow Git. Unclosed or malformed classes and descending ranges retain raw-name fallback and Git's wildcard result; they do not become new compile errors. |
| Magic | Short forms and optional delimiter; long top/literal/glob/icase/exclude/attr; repeated and empty words where accepted; unknown/conflicting magic errors. Escaped delimiters are scanned before attribute values are unescaped and validated. |
| Prefix | Separate current-directory prefix, non-top navigation within repository scope, top root anchoring, and accepted `prefix:N` as a byte count with root-context validation and a case-sensitive protected prefix. |
| Case | ASCII/C-locale byte rules, including distinct singleton/range/POSIX-class behavior. Protected prefix bytes are not case-folded. This is not Unicode normalization. |
| Attributes | Set, Unset, Unspecified and Value are distinct. All ATTR/-ATTR/!ATTR/ATTR=VALUE conditions must pass. Accepted value escapes include a comma. Missing callback means Unspecified. |
| Composition | Positive union followed by all exclusions. Exclusion-only input starts within the caller prefix. Bare `:` and combinations are tested against the recorded command/version. |
| Failure | Git-invalid magic/settings are structured errors. Wildcard failure remains nonmatch; resource exhaustion remains error. No partial successful selection is returned on failure. |

Concrete expectations are in the [13-case escaped-pattern
suite](../examples/escaped-pathspec/README.md). API strings, JSON escaping and
shell quoting are separate layers. Synthetic Windows-illegal worktree names may
be staged directly in an independent index; this does not claim NTFS supports
creating those files.

## POSIX and Windows path preprocessing

`default_pathspec_options()` selects POSIX semantics on every host. Strings are
the pattern bytes after shell argument parsing, not shell source text. A Windows
host must not silently turn backslash escapes into separators.

`options.windows=true` (CLI `--path-mode windows`) explicitly requests Windows
Git-style preprocessing. Non-top bodies and caller prefix receive separator
treatment; top and explicit `prefix:N` retain the body where the fixed baseline
does so. Candidates remain repository paths with `/`. This mode is checked
separately against Windows Git. Native Linux Git must verify POSIX non-top
cases; top-mode Windows observations cannot be relabeled as a Linux run.

The fixed-prefix recursion behavior is checked against Git's
[pathspec matching entry](https://github.com/git/git/blob/v2.56.0/dir.c) and
[wildmatch behavior](https://github.com/git/git/blob/v2.56.0/wildmatch.c), using
independently written DP and native Git differential cases. The implementation
does not copy Git code. See the [runnable input](../examples/recursive-prefix.json).

## Global settings and environment

The public `PathspecOptions` record contains the Boolean fields `literal`,
`glob`, `noglob`, `icase` and `windows`, plus the String field `git_version`.
The library takes explicit values and never reads process environment variables.
The JSON bridge accepts those five Booleans and `git_version` set to `2.43.0`
or `2.56.0` in `options`; unknown fields and other value types are errors.
`inspect` returns merged settings and each pattern's `prefix_length`.

| Setting | Effect |
| --- | --- |
| Global literal | Disable wildcard and magic interpretation, including a leading colon. |
| Global glob | Apply glob except where local literal overrides it. |
| Global noglob | Apply literal except where local glob overrides it; local magic is still parsed. |
| Global icase | Combine case-insensitive matching with other accepted modes. |

Global glob/noglob conflict. Global literal conflicts with global glob or icase;
literal plus noglob is accepted. Local literal/glob still conflict. Positive and
negative CLI flags set their corresponding field; its last explicit value wins.

The host may transport four original strings, `GIT_LITERAL_PATHSPECS`,
`GIT_GLOB_PATHSPECS`, `GIT_NOGLOB_PATHSPECS` and `GIT_ICASE_PATHSPECS`, in the
JSON `environment` object. MoonBit parses case-insensitive true/yes/on and
false/no/off, empty false, and Git's signed Int32 base-zero integers with optional
k/m/g factors. Nonzero means true. Unknown names, non-string values, malformed
numbers and overflow are errors. JSON options override corresponding raw
environment values; CLI options override JSON fields. Node transports values
and flags; it does not implement matching or Boolean conversion.

### Explicit reference version and measured numeric differences

`PathspecOptions.git_version` / JSON `options.git_version` / CLI
`--git-version` selects `2.56.0` by default or `2.43.0`. This chooses an actual
Git version, not a restricted syntax profile. Both versions retain the same
complete public pathspec target; differing outcomes remain version-specific.

The first native Linux matrix exposed numeric environment differences: 2.43.0
rejects `-2147483648` and `-2g`; 2.56.0 accepts them. The Ubuntu 24.04/glibc
reference builds accept C23 `0b`/`0B` integer prefixes; Windows Git 2.56.0 does
not. `windows` selects that numeric baseline as well as path preprocessing.
Other C runtime conventions can be adapted into explicit Boolean options.
No pathspec syntax is removed because of the environment's representation.
The differential runner records the selected version and native platform and
compares each raw string with that real Git process. These cases stay in the
suite after fixes; earlier failing runs are not represented as success.

## Resource and mutability contract

Limits protect resource use without labeling legitimate syntax unsupported.
Defaults are 256 patterns, 4096 bytes per pattern, 16384 bytes per path, 100000
candidates and 2000000/20000000 match/selection work units. Hard ceilings are
4096 patterns, 65536 bytes per pattern/path, 1000000 candidates and
100000000/200000000 work units. Aggregate patterns are capped at 1 MiB; compiled
state at 65536 units. A token costs one and a class with its bitsets seventeen.

Matching uses iterative DP rather than exponential backtracking. Steps are
deterministic work units, not CPU instructions or a whole-process memory/time
guarantee. Input conversion, validation and callback work are not DP cells.
JSON input is limited to 16 MiB/depth 64; batches to 256 requests/200000000 units.
Matching exhaustion stops without partial batch results.

Selection snapshots candidates before validation and callbacks. Replacing,
appending or clearing the caller array cannot alter that in-flight selection.
Attribute values remain caller-controlled; reproducible callers must provide a
stable, terminating callback.

## Current verification status

The [0.2.3 local record](../evidence/validation-0.2.3.json) passed 80 core
cases on each JS/Wasm GC backend, 52 Node cases, 4 Python reference-guard groups,
13 escaped combinations and the fixed-prefix CLI example, a native MoonBit
example on both backends, and 10 own API cases per backend from the extracted package.
The complete run used the official 1.0.0-rc1 compiler; the minimum remains stable 0.10.22.

[Native Linux Git 2.43.0 and 2.56.0 CI](https://github.com/2111950632/MoonPathspec/actions/runs/46889756097)
passed **444 general + 384 extended cases for each version**. The 390-case
extended suite includes 22 new fixed-prefix regressions; 6 Windows-only cases
are separately not_run on Linux. The [Linux/Windows workflow](https://github.com/2111950632/MoonPathspec/actions/runs/46889755803)
passed check, both backends, build, formatting/interface verification, examples,
Node, Python guards, differential cases, package extraction and distribution.
Windows Git 2.56.1 passed 444 + 383, with 7 POSIX-only cases not_run. See the
[compact CI record](../evidence/github-validation-0.2.3.json).

The extended runner recognizes stable Git 2.43.x/2.56.x and official Windows
build suffixes. Other families or unrecognized vendor/prerelease identifiers
fail explicitly before an index is created, rather than being mislabeled 2.56.
Actual patch versions remain recorded; the two compatibility CI builds stay
fixed at 2.43.0 and 2.56.0.

The first native run exposed C-runtime binary prefixes and version-specific
minimum signed integers; these were fixed using explicit platform/version
settings and retained in regressions. The complete public target remains the
endpoint. A finite suite is evidence for recorded inputs and versions, not a
proof of every possible pathspec or every Git command.

[Mooncakes 0.2.3 publication and actual download](../evidence/mooncakes-validation-0.2.3.json)
passed: a fresh independent consumer ran 10 API cases per backend, and the
native MoonBit example also ran on both backends from the downloaded dependency.
After the documented JS release build, the downloaded CLI selected the fixed-prefix
example correctly and rejected an empty limits filename with exit 2.
All 97 files in the immutable published archive were byte-identical to the registry
download. Later repository-only documentation updates do not alter that archive.
Historical 0.2.2/0.2.1/0.2.0/0.1.x evidence retains its original scope. Package
extraction, actual registry download and organizer review are distinct claims.
Any remaining legal-syntax gap must be fixed rather than converted to a
permanent profile exclusion.
