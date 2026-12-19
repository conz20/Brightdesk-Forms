# Brightdesk Forms Rust Engine

This small Rust N-API component accelerates export of large locally collected Forms response tables to CSV. It receives the already prepared response matrix from the trusted Forms main process, serialises it locally, and returns CSV text to the renderer's existing download flow.

## Boundaries

- No filesystem access, network access, external service, telemetry or customer-content upload.
- The existing local response model and JavaScript CSV exporter remain the compatibility path.
- Output preserves the current UTF-8 BOM, CRLF row endings, CSV quote escaping and formula-injection protection.
- Input is capped at 50 MiB / 250,000 cells; output at 100 MiB.
- The table arrives as one string and returns as the finished file. An answer that contains a separator is refused, and JavaScript writes that file.
- The native method is used when the packaged addon loads. Otherwise JavaScript writes the same file.

## Checks

- `npm run rust:fmt`
- `npm run rust:clippy`
- `npm run rust:test`
- `npm run native:build`
- `BRIGHTDESK_REQUIRE_NATIVE_ENGINE=1 npm test`
- `npm run benchmark:csv-export`
