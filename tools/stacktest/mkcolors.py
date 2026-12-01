# 住民の色の違いを見比べるページ（1 枚の HTML）を作る。先に colors.html?view=hair|skin|cloth を out/colors-*.png に撮っておく。
# 使い方：python3 tools/stacktest/mkcolors.py tools/stacktest/notes/colors-notes.html
import sys, base64, subprocess, os
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sp = os.path.join(root, 'tools', 'stacktest', 'out')
notes = open(sys.argv[1]).read()
subprocess.run(['npx', 'esbuild', 'tools/stacktest/colors.ts', '--bundle', '--format=iife', '--minify', '--target=es2022', f'--outfile={sp}/cbundle.js', '--log-level=error'], check=True, cwd=root)
js = open(f'{sp}/cbundle.js').read().replace('</script', '<\\/script')
b = lambda f: base64.b64encode(open(f'{sp}/{f}', 'rb').read()).decode()
intro, rest = notes.split('<!--more-->')
html = f'''<title>住民の色の違い</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>
/* VOICE everyday (開発の試し)
   IDEA 染め場の見本帳：同じ住民を色だけ替えて並べる
   PICTURE 選んだ色で回る一体（左がドット絵、右が積み重ね）と、色ごとの表
   COLOUR 地 #16151a、地面 #2b2a22、文字 #d8ceb8、金 #c8a860
   TYPE system sans
   LAYOUT 見出し → 選ぶ所と回る見本 → 髪・肌・服の表 → 覚え書き */
:root{{color-scheme:dark}}
*{{box-sizing:border-box;min-width:0}}
body{{background:#16151a;color:#d8ceb8;font:16px/1.6 "Hiragino Kaku Gothic ProN","Noto Sans JP",system-ui,sans-serif;margin:0;overflow-x:clip}}
.band{{padding-block:20px;padding-left:max(5vw,16px,env(safe-area-inset-left,0px));padding-right:max(5vw,16px,env(safe-area-inset-right,0px));max-width:1300px;margin:0 auto}}
h1{{font-size:clamp(26px,4vw,36px);line-height:1.1;margin:0 0 10px;color:#c8a860}}
h2{{font-size:22px;margin:34px 0 8px;color:#c8a860}}
p{{margin:0 0 10px;max-width:72ch}}
#ui{{display:flex;flex-wrap:wrap;gap:10px 20px;align-items:center;margin:12px 0;font-size:14px}}
#ui label,#ui .row{{display:flex;gap:6px;align-items:center;white-space:nowrap;min-height:32px}}
.sw{{display:flex;gap:4px}}
.sw button{{width:32px;height:32px;border:2px solid #0b0a0c;border-radius:4px;color:transparent;cursor:pointer;font-size:0}}
.sw button[aria-pressed="true"]{{outline:2px solid #c8a860;outline-offset:2px}}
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
<h1>住民の色の違い（髪 6・肌 4・服 6）</h1>
{intro}
<div id="ui"></div>
<canvas id="c"></canvas>
<p class="note">ドラッグで回せます。住民を選ぶと、その住民の見本の色に戻ります。</p>
<h2>髪 6 色</h2>
<p>一つの升の左が今のドット絵（正面）、右が積み重ね（斜め前）。帽子や頭巾のない住民で並べた。老人は灰が混じる。</p>
<div class="scroll"><img alt="髪の色" src="data:image/png;base64,{b('colors-hair.png')}"></div>
<h2>肌 4 色</h2>
<div class="scroll"><img alt="肌の色" src="data:image/png;base64,{b('colors-skin.png')}"></div>
<h2>服 6 色</h2>
<p>服の色は上着（務めの色がない所）に、ズボンは服の番号で 4 色から。</p>
<div class="scroll"><img alt="服の色" src="data:image/png;base64,{b('colors-cloth.png')}"></div>
{rest}
</div>
<script>{{
{js}
}}</script>
'''
dest = f'{sp}/colors-stack.html'
open(dest, 'w').write(html)
print(dest, len(html))
