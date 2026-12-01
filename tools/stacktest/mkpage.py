# 一体ぶんの試しのページ（1 枚の HTML）を作る。先に capture.cjs で <kind>-sheet.png・<kind>-scene.png を撮っておく。
# 使い方：python3 tools/stacktest/mkpage.py <kind> <名前> tools/stacktest/notes/<kind>-notes.html [出力先の HTML]
# 注記の HTML は <!--more--> の前が冒頭の説明、後ろが表と場面の下に入る。{img:ファイル名} は out/ の画像を埋め込む。
import sys, base64, subprocess, os
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sp = os.path.join(root, 'tools', 'stacktest', 'out')
kind, name, notes = sys.argv[1], sys.argv[2], open(sys.argv[3]).read()
out = os.path.join(root, 'tools', 'stacktest', 'out') + '/'
import re as _re
notes = _re.sub(r'\{img:([^}]+)\}', lambda mm: 'data:image/png;base64,' + base64.b64encode(open(out + mm.group(1), 'rb').read()).decode(), notes)
subprocess.run(['npx', 'esbuild', 'tools/stacktest/mpage.ts', '--bundle', '--format=iife', '--minify', '--target=es2022', f'--outfile={sp}/mbundle.js', '--log-level=error'], check=True, cwd=root)
js = open(f'{sp}/mbundle.js').read().replace('</script', '<\\/script')
b = lambda f: base64.b64encode(open(out + f, 'rb').read()).decode()
html = f'''<title>{name}の積み重ね</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>
/* VOICE everyday (開発の試し)
   IDEA 夜の箱庭の地面で、一体を回して今のドット絵と比べる見本台
   PICTURE 回りながら姿を変える一体（左がドット絵、右が積み重ね）
   COLOUR 地 #16151a、地面 #2b2a22、文字 #d8ceb8、金 #c8a860
   TYPE system sans
   LAYOUT 見出し → 回る見本と姿の選択 → すべての姿の表 → ゲームの大きさの場面 → 作り込みの覚え書き */
:root{{color-scheme:dark}}
*{{box-sizing:border-box;min-width:0}}
body{{background:#16151a;color:#d8ceb8;font:16px/1.6 "Hiragino Kaku Gothic ProN","Noto Sans JP",system-ui,sans-serif;margin:0;overflow-x:clip}}
.band{{padding-block:20px;padding-left:max(5vw,16px,env(safe-area-inset-left,0px));padding-right:max(5vw,16px,env(safe-area-inset-right,0px));max-width:1300px;margin:0 auto}}
h1{{font-size:clamp(26px,4vw,36px);line-height:1.1;margin:0 0 10px;color:#c8a860}}
h2{{font-size:22px;margin:34px 0 8px;color:#c8a860}}
p{{margin:0 0 10px;max-width:72ch}}
#ui{{display:flex;flex-wrap:wrap;gap:10px 20px;align-items:center;margin:12px 0;font-size:14px}}
#ui label{{display:flex;gap:6px;align-items:center;white-space:nowrap;min-height:32px}}
select{{background:#24222a;color:#d8ceb8;border:1px solid #3a3740;padding:6px;font-size:16px}}
input{{accent-color:#c8a860;width:18px;height:18px}}
#c{{display:block;width:100%;image-rendering:pixelated;touch-action:none;cursor:grab;border-radius:4px}}
.note{{color:#8a8478;font-size:14px}}
.scroll{{overflow-x:auto;border-radius:4px}}
.scroll img{{max-width:none;display:block;image-rendering:pixelated}}
ul{{margin:0 0 10px;padding-left:1.2em;max-width:75ch}}
li{{margin-bottom:6px}}
</style>
<div class="band">
<h1>{name}を積み重ねで作り込む</h1>
{notes.split('<!--more-->')[0]}
<div id="ui"></div>
<canvas id="c"></canvas>
<p class="note">ドラッグで回せます。姿を選ぶと、その姿のコマを順に動かします。</p>
<h2>すべての姿</h2>
<p>同じ拡大率で、今のドット絵 4 方向と、積み重ねの 8 つの角度。</p>
<div class="scroll"><img alt="すべての姿" src="data:image/png;base64,{b(kind + '-sheet.png')}"></div>
<h2>ゲームの大きさで</h2>
<p>拡大 2.6 × 画面の倍率 2。左は 4 方向、右は向きがばらばら（斜めにも向ける）。</p>
<div class="scroll"><img alt="場面" src="data:image/png;base64,{b(kind + '-scene.png')}"></div>
{notes.split('<!--more-->')[1] if '<!--more-->' in notes else ''}
</div>
<script>{{
window.KIND = '{kind}';
{js}
}}</script>
'''
dest = sys.argv[4] if len(sys.argv) > 4 else f'{sp}/{kind}-stack.html'
open(dest, 'w').write(html)
print(dest)
print(len(html))
