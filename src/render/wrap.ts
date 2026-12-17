// 吹き出しの台詞の折り返し。長い台詞が横に一本の帯にならないよう、幅の上限で行を分ける。
// 区切りは句点・読点の後ろを優先し、一つの文が上限を超える時だけ、字数でなるべく均等に切る。
// 行の頭に句読点・閉じ括弧・小さい仮名・長音を置かない（行末に残す）。行の終わりに開き括弧を置かない。

/** 行の頭に置かない字。 */
const NO_HEAD = new Set('、。，．！？」』）〉》】ー～…っゃゅょぁぃぅぇぉッャュョァィゥェォ'.split(''));
/** この字の後ろで切ってよい（文や句の区切り）。 */
const BREAK_AFTER = new Set('、。！？'.split(''));
/** 閉じ括弧（句点の後ろに続けば、その後ろを区切りにする）。 */
const CLOSE = new Set('」』）〉》】'.split(''));
/** 行の終わりに置かない字（開き括弧）。 */
const NO_TAIL = new Set('「『（〈《【'.split(''));

/**
 * text を、一行の幅が maxW 以内になるよう行に分ける。
 * widthOf は一字の幅（描画では measureText、テストでは全角=1 のような数え方）。
 */
export function wrapLines(text: string, maxW: number, widthOf: (ch: string) => number): string[] {
  const chars = [...text];
  const ws = chars.map(widthOf);
  const total = ws.reduce((a, b) => a + b, 0);
  if (total <= maxW) return [text];
  // 句読点の後ろで区切ったチャンク。閉じ括弧が続けばチャンクに含める。
  const chunks: { s: number; e: number; w: number }[] = [];
  let s = 0, w = 0;
  for (let i = 0; i < chars.length; i++) {
    w += ws[i];
    const stop = BREAK_AFTER.has(chars[i]) || (CLOSE.has(chars[i]) && i > 0 && (BREAK_AFTER.has(chars[i - 1]) || CLOSE.has(chars[i - 1])));
    const end = i === chars.length - 1 || (stop && !NO_HEAD.has(chars[i + 1]));
    if (end) { chunks.push({ s, e: i + 1, w }); s = i + 1; w = 0; }
  }
  // チャンクを詰める。収まらないチャンクは、それだけを均等に切る。
  const lines: string[] = [];
  let cur = '', curW = 0;
  const flush = () => { if (cur) lines.push(cur); cur = ''; curW = 0; };
  for (const c of chunks) {
    const str = chars.slice(c.s, c.e).join('');
    if (curW + c.w <= maxW) { cur += str; curW += c.w; continue; }
    flush();
    if (c.w <= maxW) { cur = str; curW = c.w; continue; }
    const parts = splitEven(chars.slice(c.s, c.e), ws.slice(c.s, c.e), c.w, maxW);
    // 最後の切れ端は、次のチャンクと一緒になれるよう、詰めかけの行として残す。
    for (let k = 0; k < parts.length - 1; k++) lines.push(parts[k].s);
    cur = parts[parts.length - 1].s; curW = parts[parts.length - 1].w;
  }
  flush();
  return lines;
}

/** 字の種類：ひらがな・カタカナ・漢字・そのほか。 */
function kind(ch: string): number {
  if (/[ぁ-ゖ]/.test(ch)) return 0;
  if (/[ァ-ヺー]/.test(ch)) return 1;
  if (/[一-龠々]/.test(ch)) return 2;
  return 3;
}

/** 言葉の後ろに付く仮名（この後ろは切れ目になりやすい）。 */
const PARTICLE = new Set('がはをにへでとのもて'.split(''));

/** chars[j] の前で切る時の、切れ目の悪さ。行の頭に置けない字なら切れない。 */
function cutCost(chars: string[], j: number): number {
  if (NO_HEAD.has(chars[j]) || NO_TAIL.has(chars[j - 1])) return Infinity;
  const a = kind(chars[j - 1]), b = kind(chars[j]);
  if (a === 0 && b !== 0) return PARTICLE.has(chars[j - 1]) ? 0 : 3; // 助詞の後ろで言葉が始まる所。助詞でなければ送り仮名かもしれない（渡し|場）
  if (a === 0 && PARTICLE.has(chars[j - 1])) return 2; // 助詞の後ろだが、次も仮名
  if (a === 2 && b === 0) return 5; // 漢字と送り仮名の間（起き|上がった）
  if (a !== b) return 2; // 字の種類が変わる所（カタカナの名と漢字の間など）
  return 4; // 言葉の途中かもしれない所
}

/**
 * 一つの文を、行数が最も少なく、行の長さがなるべく揃うように切る。
 * 切れ目は、狙いの長さに近いことと、言葉の切れ目らしいことの両方で選ぶ。
 */
function splitEven(chars: string[], ws: number[], total: number, maxW: number): { s: string; w: number }[] {
  const unit = Math.max(...ws);
  for (let n = Math.ceil(total / maxW); n <= chars.length; n++) {
    const target = total / n;
    const out: { s: string; w: number }[] = [];
    let i = 0, used = 0, ok = true;
    for (let k = 0; k < n - 1; k++) {
      let best = -1, bestCost = Infinity, w = 0;
      for (let j = i + 1; j < chars.length; j++) {
        w += ws[j - 1];
        if (w > maxW) break;
        // 残りが、残りの行に収まらない切れ目は選べない。
        if (total - used - w > (n - 1 - k) * maxW) continue;
        const cost = (0.7 * Math.abs(used + w - target * (k + 1))) / unit + cutCost(chars, j);
        if (cost < bestCost) { bestCost = cost; best = j; }
      }
      if (best < 0) { ok = false; break; }
      let bw = 0;
      for (let q = i; q < best; q++) bw += ws[q];
      out.push({ s: chars.slice(i, best).join(''), w: bw });
      used += bw;
      i = best;
    }
    if (!ok) continue;
    out.push({ s: chars.slice(i).join(''), w: total - used });
    if (total - used <= maxW) return out;
  }
  // 切りようがない時（一字が上限より広いなど）は、一字ずつ。
  return chars.map((c, q) => ({ s: c, w: ws[q] }));
}
