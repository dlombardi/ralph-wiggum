# Selector Fix Guide (SELECTOR_MISMATCH Classification)

When Phase 3 QA fails with SELECTOR_MISMATCH classification (>70% of failures occur at early steps with timeout/not-found errors), follow this workflow to fix the selectors in qa-checklist.json.

## Step 1: Identify the Actual UI Pattern

For each failing check, find the component code:

```bash
# Find where testid attributes are defined
grep -r "data-testid" src/ --include="*.tsx" --include="*.jsx"

# Find where button/link text appears
grep -r "Submit\|Cancel\|Save" src/ --include="*.tsx" --include="*.jsx"
```

## Step 2: Map UI Pattern to Correct Selector

| UI Pattern | Wrong Selector | Correct Selector |
|------------|----------------|------------------|
| Select/Dropdown | `{ "type": "click", "selector": { "kind": "text", "text": "Option" } }` | `{ "type": "selectOption", "triggerText": "All Statuses", "optionText": "Active" }` |
| Tabs | `{ "type": "click", "selector": { "kind": "text", "text": "Tab Name" } }` | `{ "type": "click", "selector": { "kind": "role", "role": "button", "name": "Tab Name" } }` |
| Accordion | `{ "type": "assertTextVisible", "text": "Hidden Content" }` | Click trigger first: `{ "type": "click", "selector": { "kind": "text", "text": "Section Title" } }` then assert |
| Menu | `{ "type": "click", "selector": { "kind": "text", "text": "Menu Item" } }` | `{ "type": "click", "selector": { "kind": "role", "role": "menuitem", "name": "Menu Item" } }` |

## Step 3: Update qa-checklist.json

Update ONLY the `actions` array for failing checks. Keep `id`, `description`, and `expected_result` unchanged:

```bash
# Read current checklist
cat .beads/artifacts/$BEAD_ID/qa-checklist.json | jq '.checklist[] | select(.status == "failed") | .id'

# Edit the checklist - update actions only, reset status to pending
```

## Step 4: Reset Status

For each updated check, set `"status": "pending"` so Phase 3 will re-run it.

## Step 5: Validate Updated Checklist

```bash
echo "=== Validating updated qa-checklist.json ==="
jq -e '.checklist | length > 0 and all(.[]; .actions | length > 0)' .beads/artifacts/$BEAD_ID/qa-checklist.json
```
