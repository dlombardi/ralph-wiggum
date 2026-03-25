# QA Action Syntax Reference

Action objects for `qa-checklist.json`. Source of truth: the `ActionSchema` Zod type in the QA harness.

## Navigation

- `{ "type": "navigate", "path": "/path" }` — Go to a path

## Clicks

**Role-based (preferred for interactive elements):**
- `{ "type": "click", "selector": { "kind": "role", "role": "button", "name": "Label" } }` — Click button
- `{ "type": "click", "selector": { "kind": "role", "role": "link", "name": "Label" } }` — Click link
- Valid roles: `button`, `link`, `textbox`, `checkbox`, `text`, `heading`, `img`, `menuitem`, `option`, `combobox`

**Text-based:**
- `{ "type": "click", "selector": { "kind": "text", "text": "Label" } }` — Click by text content

**TestID-based (PREFERRED when available):**
- `{ "type": "click", "selector": { "kind": "testid", "testId": "btn-submit" } }` — Click by data-testid
- Check the codebase for `data-testid` attributes on interactive elements

## Hover

- `{ "type": "hover", "selector": { "kind": "role", "role": "button", "name": "Label" } }` — Hover over element
- `{ "type": "hover", "selector": { "kind": "text", "text": "Label" } }` — Hover over text
- `{ "type": "hover", "selector": { "kind": "testid", "testId": "some-testid" } }` — Hover by testid

## Dropdowns/Selects

- `{ "type": "selectOption", "triggerTestId": "filter-status", "optionText": "Active" }` — Click trigger by testid, then select (PREFERRED)
- `{ "type": "selectOption", "triggerText": "All Statuses", "optionText": "Active" }` — Click trigger by text (fallback)

## Form Filling

- `{ "type": "fill", "label": "Field Label", "value": "input value" }` — Fill input by label

## Text Assertions

- `{ "type": "assertTextVisible", "text": "Some text" }` — Assert text is visible
- `{ "type": "assertTextNotVisible", "text": "Some text" }` — Assert text is NOT visible

## Element Assertions

- `{ "type": "assertElementVisible", "role": "button", "name": "Label" }` — Assert element visible
- `{ "type": "assertElementNotVisible", "role": "button", "name": "Label" }` — Assert element NOT visible

## URL Assertions

- `{ "type": "assertUrl", "path": "/expected/path" }` — Assert URL matches
- `{ "type": "assertUrlContains", "substring": "/partial" }` — Assert URL contains substring

## Waiting

- `{ "type": "waitForLoadState", "state": "networkidle" }` — Wait for network idle (also: `load`, `domcontentloaded`)
- `{ "type": "waitForText", "text": "Loading" }` — Wait for text to appear
- `{ "type": "waitForTextGone", "text": "Loading" }` — Wait for text to disappear
- `{ "type": "wait", "ms": 1000 }` — Wait N milliseconds

## Screenshots

- `{ "type": "screenshot", "name": "filename" }` — Take screenshot
