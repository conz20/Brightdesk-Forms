# Local form response import and export

> **Status:** Product implementation brief. This is not a statement that every listed workflow already exists.

## Scope

Brightdesk Forms owns form definitions, question types, validation rules, response records and local export formats. Shared processing may provide safe file inspection and progress metadata.

## Required behaviour

- Import response files only after explicit local selection.
- Inspect file signatures and validate container structure, size, row count, question count and attachment limits before parsing.
- Preview detected columns and map them to form questions before importing.
- Validate required fields and question-specific values without silently changing original answers.
- Keep response import atomic: either the approved batch is committed or the prior response set remains unchanged.
- Report progress and allow safe cancellation for large response sets.
- Keep attachments local and reference them through product-owned identifiers; do not fetch linked media automatically.
- Export responses in documented portable formats with clear handling of unsupported fields and attachments.

## Ownership

Forms owns form and response schemas, question validation, consent/status messaging and export semantics. Common Libraries owns reusable validation/progress contracts only. Engine may provide local file-signature inspection and image metadata.

## Acceptance checks

Test invalid columns, duplicate responses, required-question failures, malicious file types, oversized attachments, partial imports, cancellation, export round-trips and missing local attachments.