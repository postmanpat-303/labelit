import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  inkjetStocks, numberedDesign, numberedFields, planInkjetSheets, searchInkjetStocks, stockPositions
} from "../src/inkjet-sheets.mjs";

const j8165 = inkjetStocks.find(stock => stock.id === "J8165");
const positions = stockPositions(j8165);
const design = { elements: [{ type: "text", text: "POSITION 004" }] };
const field = numberedFields(design)[0];
const numbered = (page, start = "4", step = "1") =>
  page.map(position => numberedDesign(design, field, start, step, position.raster).elements[0].text);

describe("Avery J8165 preset", () => {
  it("is the first stock in the catalogue", () => {
    assert.equal(inkjetStocks[0], j8165);
  });

  it("uses Avery's precise dimensions on a 2 × 4 A4 grid", () => {
    assert.equal(j8165.labelWidth, 99.06);
    assert.equal(j8165.labelHeight, 67.73);
    assert.deepEqual([j8165.columns, j8165.rows], [2, 4]);
    assert.deepEqual([j8165.width, j8165.height], [210, 297]);
    assert.equal(positions.length, 8);
  });
});

describe("stock search", () => {
  for (const query of ["J8165", "j8165", "J8165-100", "j8165-100", "avery j8165-100", "7165", "L7165", "99.1 × 67.7", "99.06x67.73"]) {
    it(`finds J8165 for ${JSON.stringify(query)}`, () => {
      assert.ok(searchInkjetStocks(query).some(stock => stock.id === "J8165"));
    });
  }

  it("resolves pack sizes sharing a template to the same layout", () => {
    for (const pack of ["J8165-25", "J8165-100"]) {
      assert.equal(searchInkjetStocks(pack)[0]?.id, "J8165");
    }
  });
});

describe("stock geometry", () => {
  for (const stock of inkjetStocks) {
    it(`${stock.id} fits within its ${stock.paper} sheet`, () => {
      for (const position of stockPositions(stock)) {
        assert.ok(position.x >= -0.01 && position.y >= -0.01, `origin ${position.x}, ${position.y}`);
        assert.ok(position.x + stock.labelWidth <= stock.width + 0.01, `right edge at ${position.x + stock.labelWidth}`);
        assert.ok(position.y + stock.labelHeight <= stock.height + 0.01, `bottom edge at ${position.y + stock.labelHeight}`);
      }
    });
  }
});

describe("single label mode", () => {
  it("prints one label at the chosen position and leaves the rest blank", () => {
    const pages = planInkjetSheets(positions, new Set(), "single", 3, 1);
    assert.equal(pages.length, 1);
    assert.equal(pages[0].length, 1);
    assert.equal(pages[0][0].slot, 3);
  });

  it("prints nothing when the chosen position is used", () => {
    assert.deepEqual(planInkjetSheets(positions, new Set([3]), "single", 3, 1), []);
  });
});

describe("fill sheet mode", () => {
  it("places eight copies on a fresh sheet", () => {
    const pages = planInkjetSheets(positions, new Set(), "fill", 0, 1);
    assert.equal(pages.length, 1);
    assert.equal(pages[0].length, 8);
    assert.ok(pages[0].every(position => position.raster === 0));
  });

  it("skips positions marked as used", () => {
    const pages = planInkjetSheets(positions, new Set([0, 1, 2]), "fill", 0, 1);
    assert.equal(pages[0].length, 5);
    assert.ok(pages[0].every(position => ![0, 1, 2].includes(position.slot)));
  });
});

describe("sequential numbering mode", () => {
  it("produces POSITION 004 through POSITION 011 with start 4 and step 1", () => {
    const pages = planInkjetSheets(positions, new Set(), "sequence", 0, 8);
    assert.equal(pages.length, 1);
    assert.deepEqual(numbered(pages[0]), [
      "POSITION 004", "POSITION 005", "POSITION 006", "POSITION 007",
      "POSITION 008", "POSITION 009", "POSITION 010", "POSITION 011"
    ]);
  });

  it("continues the sequence across sheets", () => {
    const pages = planInkjetSheets(positions, new Set(), "sequence", 0, 10);
    assert.deepEqual(pages.map(page => page.length), [8, 2]);
    const texts = numbered(pages.flat());
    assert.equal(texts[0], "POSITION 004");
    assert.equal(texts.at(-1), "POSITION 013");
  });

  it("skips used positions on the first sheet and uses fresh stock after", () => {
    const pages = planInkjetSheets(positions, new Set([0, 1]), "sequence", 0, 10);
    assert.deepEqual(pages.map(page => page.length), [6, 4]);
    assert.ok(pages[0].every(position => ![0, 1].includes(position.slot)));
  });

  it("keeps longer starting numbers intact", () => {
    assert.equal(numberedDesign(design, field, "12345", "1", 0).elements[0].text, "POSITION 12345");
  });
});

describe("numbered field detection", () => {
  it("finds numeric portions of text elements", () => {
    assert.equal(field.digits, "004");
    assert.equal(field.text, "POSITION 004");
  });

  it("ignores non-text elements", () => {
    const mixed = { elements: [{ type: "barcode", text: "123" }, { type: "text", text: "A1" }] };
    const fields = numberedFields(mixed);
    assert.equal(fields.length, 1);
    assert.equal(fields[0].digits, "1");
  });
});
