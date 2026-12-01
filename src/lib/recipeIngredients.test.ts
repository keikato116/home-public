import { describe, it, expect } from "vitest";
import { ingredientLines, splitNameAmount } from "./recipeIngredients";

describe("ingredientLines", () => {
  it("「，」でつながった1段落を1行ずつに分ける", () => {
    const text = "牛すね肉（和牛・室温）240g，塩 小さじ1/4，黒こしょう 少々，玉ねぎ 1コ（200g），じゃがいも（メークイン）1コ（160g）";
    expect(ingredientLines(text)).toEqual([
      { name: "牛すね肉（和牛・室温）", amount: "240g" },
      { name: "塩", amount: "小さじ1/4" },
      { name: "黒こしょう", amount: "少々" },
      { name: "玉ねぎ", amount: "1コ（200g）" },
      { name: "じゃがいも（メークイン）", amount: "1コ（160g）" },
    ]);
  });

  it("改行で入っている材料はそのまま1行ずつ", () => {
    expect(ingredientLines("鶏もも肉 1枚\n醤油　大さじ2\n\n砂糖大さじ1")).toEqual([
      { name: "鶏もも肉", amount: "1枚" },
      { name: "醤油", amount: "大さじ2" },
      { name: "砂糖", amount: "大さじ1" },
    ]);
  });

  it("分量が読み取れなければ名前だけ", () => {
    expect(splitNameAmount("【たれ】")).toEqual({ name: "【たれ】", amount: "" });
    expect(splitNameAmount("塩少々")).toEqual({ name: "塩", amount: "少々" });
  });
});
