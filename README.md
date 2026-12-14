# Ledger

A monthly budget tracker that runs entirely in the browser. No account, no backend — your data stays in `localStorage`.

I built it to answer one question quickly: *am I spending faster than I should this month?* The bar at the top shows how much of the budget is used, and the thin marker shows where you'd be if you spent evenly. If the bar runs past the marker, it turns amber.

![Ledger screenshot](screenshot.png)

## Features

- Add, edit and delete income and expenses (with undo)
- Budget pace: remaining amount, daily allowance for the rest of the month
- Spending by category — click a category to filter the list
- Search, filter by type and category, switch between months
- Transactions grouped by day
- CSV export and import (the parser handles quoted fields and commas inside notes)
- Inline budget editing
- Works on phones; keyboard accessible

## Tech

Plain JavaScript (ES modules), HTML and CSS. No frameworks or build step.

```
js/
  store.js   state, persistence, simple pub/sub
  app.js     rendering and event handling
  csv.js     CSV export / import
  format.js  money and date formatting
```

## Running locally

ES modules don't load from `file://`, so serve the folder:

```bash
python3 -m http.server
# open http://localhost:8000
```

Or use the VS Code "Live Server" extension.

## Ideas for later

- Recurring transactions (rent, subscriptions)
- Per-category budgets
- Sync across devices with a small backend

