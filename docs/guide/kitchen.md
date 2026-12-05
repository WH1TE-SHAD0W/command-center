# Kitchen

Saving and finding the dishes you have cooked: by chat, and on the menu page.

## The menu page (KIT-013)

Open **Replicator** in the top bar. The menu lists your dishes grouped by type, with servings and
tags. Type in the search line and press Enter (accents are ignored), or pick a course to show only
that type. Tap a dish to open its recipe page (KIT-014).

## The recipe page (KIT-014)

The recipe page shows the dish's name, its variant label if it has one, type, servings, tags,
source (shown as the website's name, and linked in a new tab), and its photos, newest first. With
several photos, pick a thumbnail to switch the big one. An archived dish still opens, marked
"Archived". An unknown dish shows a "not found" page.

Below the overview, the ingredients table (KIT-017) lists each ingredient's amount, unit, name and
note, in the order you entered them. A dish with no ingredients shows no table.

Below the ingredients, the steps (KIT-018) are listed in order, numbered. A dish with no steps
shows no list.

At the bottom, the **Archive dish** button (KIT-019) hides the dish from the menu. The browser asks
you to confirm first. Nothing is deleted: an archived dish still opens here, and **Unarchive dish**
brings it back to the menu. Photos are not added from the browser; send them to Hermes (KIT-011).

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

## Photos (KIT-011)

Send Hermes a photo of a dish. Hermes asks for a one-time link (`request_upload`), uploads the
file to it and adds it to the recipe (`attach_photo`). jpeg, png and webp up to 20 MB are
accepted. The link works for one successful upload within 10 minutes. Photos are stored privately
and are shown on the recipe page (KIT-014).

Once a photo is attached, the app resizes it in the background to 320, 640, 960 and 1280 pixels
wide (KIT-016), and serves those at `/img/<key>?w=<width>` behind your login (KIT-012). Until a
copy is ready you get the original. If a resize keeps failing, attach the photo again.

## Not there yet

Adding photos from the browser is not offered: photos come in through Hermes (KIT-019).
