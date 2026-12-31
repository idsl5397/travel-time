import test from "node:test";
import assert from "node:assert/strict";
import { avatarUrl, initial } from "../src/lib/avatar.js";

test("頭像：自訂優先，沒設定用 Google，不認得的值退回 Google", () => {
    const picture = "https://lh3.googleusercontent.com/a/x";
    assert.equal(avatarUrl({ avatar: "", picture }), picture);
    assert.equal(avatarUrl({ avatar: "cat:wave", picture }), "/cats/wave.webp");
    assert.equal(avatarUrl({ avatar: "cat:dragon", picture }), picture);
    assert.equal(avatarUrl({ avatar: "data:image/jpeg;base64,AA", picture }), "data:image/jpeg;base64,AA");
    assert.equal(avatarUrl(undefined), "");
});

test("沒有圖時顯示名字第一個字", () => {
    assert.deepEqual([initial("amy"), initial("小安"), initial("")], ["A", "小", "?"]);
});
