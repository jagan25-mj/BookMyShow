import { test } from "node:test";
import assert from "node:assert/strict";
import { cell, csv } from "../lib/csv.ts";

test("cells are quoted when needed", () => {
  assert.equal(cell('He said "hi", then left'), '"He said ""hi"", then left"');
  assert.equal(cell("plain"), "plain");
  assert.equal(cell(null), "");
});

test("formula-looking values can't run in a spreadsheet", () => {
  assert.equal(cell("=HYPERLINK(\"x\")"), "\"'=HYPERLINK(\"\"x\"\")\"");
  assert.equal(cell("+91 98"), "'+91 98");
  assert.equal(cell("@SUM(A1)"), "'@SUM(A1)");
});

test("rows end with CRLF", () => {
  assert.equal(csv(["a", "b"], [[1, 2]]), "a,b\r\n1,2\r\n");
});
