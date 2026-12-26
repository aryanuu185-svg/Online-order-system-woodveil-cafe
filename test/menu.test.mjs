import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("menu preserves categories and 73 existing items", () => {
  const menu = JSON.parse(readFileSync(new URL("../public/menu.json", import.meta.url), "utf8"));
  assert.equal(menu.categories.length, 12);
  assert.equal(menu.items.length, 73);
});

test("every menu item has a valid server price", () => {
  const menu = JSON.parse(readFileSync(new URL("../public/menu.json", import.meta.url), "utf8"));
  for (const item of menu.items) {
    assert.ok(Number.isInteger(item.price));
    assert.ok(item.price > 0);
  }
});
