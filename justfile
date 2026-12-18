# Serve the app with live reload on http://127.0.0.1:3000/
serve:
    bun --hot serve.ts

# Write the static site to dist/
build:
    rm -rf dist
    bun build ./src/index.html --outdir dist --minify

# Format check and typecheck
check:
    prettier --check .
    ./node_modules/.bin/tsc

test:
    bun test
