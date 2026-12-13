# Formatting colour palette integration

Brightdesk Design System provides an optional local palette in `css/formatting-palette.css`, containing 242 neutral swatches for customer-authored form presentation. It is separate from Brightdesk workspace colours and product accents.

Canonical stylesheet: [Brightdesk Design System formatting palette](https://github.com/conz20/Brightdesk-Design-System/blob/main/css/formatting-palette.css).
Usage guide: [FORMATTING_COLOR_PALETTE.md](https://github.com/conz20/Brightdesk-Design-System/blob/main/docs/FORMATTING_COLOR_PALETTE.md).

## Forms use cases

Forms may use this palette for user-selected form theme colours, question-section styling and customer-facing response visualisations where those controls exist.

## Product rules

- Keep the palette optional and scoped to the authored form content and preview.
- Do not replace Brightdesk application branding or product accent tokens.
- Do not use arbitrary palette colours for required-field, invalid-answer, warning or success states; retain semantic product tokens for those states.
- Check foreground/background contrast for both form author preview and respondent views.
- Preserve user-selected values when the form is saved, reopened or exported.
- Do not silently update existing form themes when the palette becomes available.

This is integration guidance only; it does not claim that new form theme or colour-picker controls have been implemented.