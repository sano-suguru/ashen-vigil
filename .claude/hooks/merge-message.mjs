// PR をマージする gh api のコマンドに、コミットの件名と本文の指定がなければ止める。
// 文面を渡さずに squash すると、GitHub が作者の違うコミットを
// `Co-authored-by: Claude` として本文に書き足すため（CLAUDE.md「コミットと PR」）。
import { readFileSync } from 'node:fs'

let command = ''
try {
  command = JSON.parse(readFileSync(0, 'utf8')).tool_input?.command ?? ''
} catch {
  process.exit(0)
}

if (!/\bgh\s+api\b/.test(command)) process.exit(0)
if (!/pulls\/\d+\/(merge|ccr\/auto_merge)\b/.test(command)) process.exit(0)
// マージ済みかを調べるだけの GET は通す。
if (!/(-X|--method)[\s=]*['"]?PUT\b/i.test(command)) process.exit(0)

const problems = []
// 空の値は GitHub が指定なしと見なすので、値があることまで見る。
if (!/commit_title=(?!\s|$|['"]\s*['"])/.test(command)) problems.push('commit_title（件名）')
if (!/commit_message=(?!\s|$|['"]\s*['"])/.test(command)) problems.push('commit_message（本文）')
if (/co-authored-by/i.test(command)) problems.push('Co-authored-by の行を含めない')

if (problems.length > 0) {
  process.stderr.write(
    `PR のマージを止めました。次を直してから実行してください：${problems.join('・')}。\n` +
      '件名と本文を明示しないと、GitHub が Co-authored-by: Claude を書き足します。\n',
  )
  process.exit(2)
}
