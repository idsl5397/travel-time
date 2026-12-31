import test from "node:test";
import assert from "node:assert/strict";
import { canApplyNow } from "../src/lib/updatePolicy.js";

const at = (patch) => canApplyNow({ moment: "found", sinceOpen: 1000, touched: false, busy: false, sinceLastTry: Infinity, ...patch });

test("剛打開還沒操作就直接換新版，用到一半不打斷", () => {
    assert.equal(at({}), true);
    assert.equal(at({ touched: true }), false);
    assert.equal(at({ sinceOpen: 60000 }), false);
});

test("切到別的 App 時換新版，但填表單時不動", () => {
    assert.equal(at({ moment: "hidden", sinceOpen: 9e6, touched: true }), true);
    assert.equal(at({ moment: "hidden", busy: true }), false);
});

test("剛換過就不再自動換，避免一直重新整理", () => {
    assert.equal(at({ sinceLastTry: 5000 }), false);
    assert.equal(at({ moment: "hidden", sinceLastTry: 5000 }), false);
});
