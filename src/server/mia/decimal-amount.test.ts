import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canonicalDecimalText, sameDecimalAmount } from "./service";

describe("exact decimal amounts", () => {
  it("treats equivalent decimal text as the same amount and keeps a tiny remainder", () => {
    assert.equal(sameDecimalAmount("0.00000000000000000000", "0"), true);
    assert.equal(sameDecimalAmount("0.000550000", "0.00055"), true);
    assert.equal(sameDecimalAmount("0.10", "0.1"), true);
    assert.equal(canonicalDecimalText("0.00000000000000000000"), "0");
    assert.equal(sameDecimalAmount("0.0005500001", "0.00055"), false);
    assert.equal(sameDecimalAmount("0.00000000000000000001", "0"), false);
  });
});
