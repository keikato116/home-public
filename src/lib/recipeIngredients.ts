// レシピの材料を、1行に1つ（左に材料名・右に分量）で出すための整形。
//
// 取り込んだレシピは「牛すね肉 240g，塩 小さじ1/4，…」のように1段落につながっていることがある。
// 改行が無く「，」「,」で区切られていれば、そこで分ける（「、」は材料名の中にも出るので、
// 「，」「,」が無いときだけ使う）。

export interface IngredientLine {
  name: string;
  /** 分量。読み取れなければ空 */
  amount: string;
}

function splitItems(text: string): string[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out: string[] = [];
  for (const line of lines) {
    let parts = line.split(/\s*[，,]\s*/);
    if (parts.length === 1 && (line.match(/、/g) ?? []).length >= 2) parts = line.split(/\s*、\s*/);
    out.push(...parts.map((p) => p.trim()).filter(Boolean));
  }
  return out;
}

/** 「玉ねぎ 1コ（200g）」→ 玉ねぎ / 1コ（200g）。「じゃがいも（メークイン）1コ」のように空白が無ければ、数字の前で分ける */
export function splitNameAmount(item: string): IngredientLine {
  const s = item.replace(/^[・･\-–—\s]+/, "").trim();
  // 最後の空白で分ける（全角の空白も）
  const sp = s.match(/^(.*\S)[\s　]+(\S+)$/);
  if (sp) return { name: sp[1].trim(), amount: sp[2] };
  // 空白が無い: 「大さじ」「小さじ」「約」や数字で始まる分量を後ろから探す
  const m = s.match(/^(.+?)((?:大さじ|小さじ|約)?[0-9０-９½¼¾][\s\S]*)$/);
  if (m && m[1].length > 0) return { name: m[1].trim(), amount: m[2].trim() };
  const vague = s.match(/^(.+?)(少々|適量|適宜|ひとつまみ|少量|お好みで)$/);
  if (vague) return { name: vague[1].trim(), amount: vague[2] };
  return { name: s, amount: "" };
}

export function ingredientLines(text: string): IngredientLine[] {
  return splitItems(text).map(splitNameAmount);
}
