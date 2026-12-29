# The commands for this repository.

# List the recipes
default:
    @just --list

_deps:
    bun install --frozen-lockfile

# Serve the app with live reload on http://127.0.0.1:8080/
[arg("port", long)]
serve port="8080": _deps
    bun --hot serve.ts {{ quote(port) }}

# Write the static site to dist/
build: _deps
    rm -rf dist
    bun build ./src/index.html --outdir dist --minify

# Format every file (treefmt.toml). `just fmt --check` only reports.
fmt *flags:
    treefmt {{ if flags == "--check" { "--ci" } else { flags } }}

# Check the types
lint: _deps
    bun run tsc

# Run the tests
test: _deps
    bun test

# Everything CI runs: format check, lint, tests, build
check: (fmt "--check") lint test build

# Build the image for the local architecture (smoke test before a release).
image:
    docker buildx build --load -t polyphony:dev .

# Tag vX.Y.Z from package.json and push (CI on GitHub publishes the image). --check only validates.
release *flags:
    #!/usr/bin/env bash
    set -euo pipefail
    version="$(jq -r .version package.json)"
    tag="v${version}"
    [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "release: package.json version '$version' is not X.Y.Z" >&2; exit 1; }
    ! git rev-parse -q --verify "refs/tags/$tag" >/dev/null || { echo "release: tag $tag exists; bump package.json" >&2; exit 1; }
    [[ -z "$(git status --porcelain)" ]] || { echo "release: working tree is not clean; commit first" >&2; exit 1; }
    git fetch -q origin
    [[ "$(git rev-parse HEAD)" == "$(git rev-parse '@{u}')" ]] || { echo "release: HEAD differs from upstream; push or pull first" >&2; exit 1; }
    just check
    if [[ "{{ flags }}" == *--check* ]]; then echo "$tag is ready"; exit 0; fi
    git tag -a "$tag" -m "Release $version"
    git push origin "$tag"
    echo "release: pushed $tag; CI publishes ghcr.io/bfeitknecht/polyphony"
