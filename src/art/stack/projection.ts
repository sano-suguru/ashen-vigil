// 立体の一層と、潰して重ねる絵の一行との対応。向きと横幅が同じなら、別の姿でも使える。
// 目の前の透明な空間を何度も逆回転させないよう、見に行く順で配列の添字を持つ。
import { SQ } from '../../render/voxel';

interface MapOfLayer {
  readonly cells: Int32Array;
  readonly depth: Float64Array;
  readonly center: number;
}
const cache = new Map<string, MapOfLayer>();
let bytes = 0;
const LIMIT = 12 << 20;
export function projection(width: number, angle: number, W: number): MapOfLayer {
  const key = width + '/' + angle;
  const old = cache.get(key);
  if (old) { cache.delete(key); cache.set(key, old); return old; }
  const c = Math.cos(angle), s = Math.sin(angle), half = width / 2, ax = W / 2;
  const center = Math.ceil(Math.hypot(half, half) * SQ) + 2;
  const cells = new Int32Array((2 * center + 1) * W * 6);
  const depth = new Float64Array(width * width);
  for (let y = 0, i = 0; y < width; y++) for (let x = 0; x < width; x++)
    depth[i++] = (x + 0.5 - half) * s + (y + 0.5 - half) * c;
  const sample = (u: number, v: number): number => {
    const x = Math.floor(u * c + v * s + half), y = Math.floor(-u * s + v * c + half);
    return x >= 0 && y >= 0 && x < width && y < width ? x + y * width : -1;
  };
  // SQ は 0.5。奥行き二列のうち手前を優先し、どちらも空なら指や刃のように細い物だけを四隅で拾う。
  for (let Y = -center, i = 0; Y <= center; Y++) for (let X = 0; X < W; X++) {
    const a = sample(X + 0.5 - ax, (Y + 0.25) / SQ), b = sample(X + 0.5 - ax, (Y + 0.75) / SQ);
    const latter = b >= 0 && (a < 0 || depth[b] > depth[a]);
    cells[i++] = latter ? b : a; cells[i++] = latter ? a : b;
    cells[i++] = sample(X + 0.2 - ax, (Y + 0.2) / SQ);
    cells[i++] = sample(X + 0.8 - ax, (Y + 0.2) / SQ);
    cells[i++] = sample(X + 0.2 - ax, (Y + 0.8) / SQ);
    cells[i++] = sample(X + 0.8 - ax, (Y + 0.8) / SQ);
  }
  const table = { cells, depth, center };
  cache.set(key, table); bytes += cells.byteLength + depth.byteLength;
  while (bytes > LIMIT && cache.size) {
    const [id, v] = cache.entries().next().value!;
    cache.delete(id); bytes -= v.cells.byteLength + v.depth.byteLength;
  }
  return table;
}
