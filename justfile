# List the recipes
default:
    @just --list

# Serve the app with live reload on http://127.0.0.1:8080/
[arg("port", long)]
serve port="8080":
    bun --hot serve.ts {{ quote(port) }}

# Write the static site to dist/
build:
    rm -rf dist
    bun build ./src/index.html --outdir dist --minify

# Format every file (treefmt.toml). `just fmt --check` only reports.
fmt *flags:
    treefmt {{ if flags == "--check" { "--ci" } else { flags } }}

# Check the types
lint:
    ./node_modules/.bin/tsc

# Run the tests
test:
    bun test

# Everything: format check, lint, tests, build
check: (fmt "--check") lint test build
