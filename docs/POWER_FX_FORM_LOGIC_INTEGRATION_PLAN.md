# Brightdesk Forms — local form logic integration plan

## Current product boundary

Brightdesk Forms is a local desktop form builder. Its current question types include short answer, long answer, single choice, multiple choice and date. Required-answer validation, preview, response capture and saved responses are handled on this device.

Branching logic, calculated questions, scoring and cloud response collection are not current first-use features. Do not describe them as complete.

## Microsoft source already preserved

- Fluent UI Web Components 3.2.6: selected MIT-licensed UI source snapshot, not yet loaded by the renderer.
- Microsoft Power Fx: MIT-licensed C#/.NET source snapshot, not connected to Brightdesk Forms.
- Exact source and licence provenance is retained in the vendor source folders and [Microsoft source import map](MICROSOFT_SOURCE_IMPORT_MAP.md).

The Fluent UI package's full FAST/token/utility dependency closure must be pinned and bundled locally before renderer use.

## Proposed first feature: local form logic

Use a constrained expression engine for:
- Conditional question visibility.
- Show/hide sections based on earlier answers.
- Requiredness rules.
- Answer validation and readable error messages.
- Basic calculated values and scoring, only after a separate feature decision.

A rule should be bound to an explicit question ID and evaluate only against the current response/form context. Do not use question text as an identifier. Rules must be deterministic, side-effect-free and inspectable.

Initial boundaries:
- No external data sources, webhooks, connectors, account lookups or remote calls.
- No custom JavaScript, arbitrary code execution, file/process access or reflection.
- No rules that write to unrelated forms or modify existing responses.
- A response remains local and is saved through the current Brightdesk form service.
- Form preview and response review must use the same validation result to avoid inconsistent behaviour.

## Power Fx integration boundary

Microsoft Power Fx is published as C#/.NET source, not a drop-in JavaScript package. It could be evaluated as an expression language for visible/required rules, but this needs a native packaging proof first.

1. Inspect the exact Power Fx project/package graph and all dependency licences.
2. Build a minimal local evaluation prototype in a separate Brightdesk Engine boundary; do not add .NET API calls or hosted Power Apps connectors.
3. Confirm a self-contained cross-platform package can be produced without requiring customers to install .NET separately. NativeAOT support, binary size and startup cost must be measured, not assumed.
4. Expose a versioned, bounded request/response interface containing only local form metadata and the current answer set.
5. Enforce a Brightdesk function allowlist and resource limits. No connector, network, filesystem or environment access.
6. If the Power Fx runtime is too heavy or cannot meet the offline requirements, retain it as reference and implement the smallest Brightdesk-owned deterministic rule language.

## Fluent UI controls

Potential controls include text fields, text areas, checkboxes, radio/select inputs, buttons and dialogs. Use them as presentation elements only. Brightdesk remains responsible for keyboard interaction, accessible labels, validation, form state, response persistence and the original Brightdesk design system.

## Verification gates

- Existing forms and saved responses load unchanged.
- Conditional visibility does not erase hidden answers unless the user explicitly chooses a defined policy.
- Required and validation rules behave identically in editor, preview and response capture.
- Formula/rule errors are visible and do not block unrelated questions.
- Test cycles, missing references, renamed/deleted questions, malformed expressions and hostile input.
- Verify rules run with network access disabled and cannot call external services.
- Test keyboard navigation, screen readers, reduced motion and packaged offline operation across Windows/macOS/Linux.

## Current status

**Source snapshots only; no Power Fx or Fluent UI runtime integration is complete.** The current Forms service and local response storage remain unchanged. This plan records a staged route for future local form logic without adding cloud behaviour.