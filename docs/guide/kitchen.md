# Kitchen

Saving and finding the dishes you have cooked, by chat. There is no kitchen web page yet.

## Connect once

Connect Hermes to the app's MCP server first: see
[using-the-app.md](using-the-app.md#connecting-hermes).

## What you can ask (KIT-010)

| Tool | What it does |
|---|---|
| `create_recipe` | Saves a dish. Only the name and the type are required |
| `search_recipes` | Finds dishes by name, tag or ingredient |
| `get_recipe` | Shows one dish with every field |
| `update_recipe` | Changes the fields you give; a list you give replaces the old list |

Say it in plain words, for example "save today's synthetic bean soup, 4 servings".

- **Type** is one of starter, soup, main, side, dessert, breakfast, snack, drink, sauce (KIT-001).
- **Tags** come from the fixed list (KIT-002).
- **Duplicates** are refused, ignoring capitals and accents. For a real variant of a dish, give a
  variant label (KIT-005).
- **Search** ignores accents. Each word matches the start of a word, and all words must match
  (KIT-008).

## Not there yet

Photos, a menu page, listing every recipe at once, and archiving by chat.
