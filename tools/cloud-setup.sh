#!/bin/bash
# クラウドの作業場所（Claude Code のクラウド・Codex Cloud など）を整える。
# 各サービスの環境のセットアップスクリプトからは、これを呼ぶ一行だけにする（例：bash ashen-vigil/tools/cloud-setup.sh）。
# どこから呼ばれても、置き場所がどこでも動くように、パスはこのファイルの場所から辿る。何度流しても同じ結果になる。
# Node と cf は ~/.local/bin に置くので、そこがセッションの PATH に入っているサービスで使う（Claude Code のクラウドは入っている）。
set -euo pipefail

# 版を固定する（latest だと作り直すたびにふるまいが変わりうる）。NODE_VER は手で .nvmrc の版の範囲に保つ
NODE_VER=v26.15.1
NPM_VER=12.2.3
CF_VER=1.3.0
FONTTOOLS_VER=4.69.1
BROTLI_VER=1.2.1

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="$HOME/.local/bin"
mkdir -p "$BIN"
export PATH="$BIN:$PATH"

# Node：同じ版がもう入っていれば入れ直さない
if [ "$(node -v 2>/dev/null || true)" != "$NODE_VER" ]; then
  case "$(uname -m)" in
    x86_64) ARCH=x64 ;;
    aarch64 | arm64) ARCH=arm64 ;;
    *) echo "この CPU（$(uname -m)）向けの Node は入れられない" >&2; exit 1 ;;
  esac
  NAME="node-${NODE_VER}-linux-${ARCH}"
  NODE_DIR="/opt/$NAME"
  # 途中で切れた展開を入れ終えたと見なさないよう、同じ /opt の中の別の場所に広げ終えてから名前を変える
  if [ ! -d "$NODE_DIR" ]; then
    TMP="$(mktemp -d /opt/.node-XXXXXX)"
    trap 'rm -rf "$TMP"' EXIT
    curl -fsSL "https://nodejs.org/dist/${NODE_VER}/${NAME}.tar.xz" | tar -xJ -C "$TMP"
    mv "$TMP/$NAME" "$NODE_DIR"
  fi
  ln -sf "$NODE_DIR/bin/"{node,npm,npx} "$BIN/"
fi

if [ "$(npm -v)" != "$NPM_VER" ]; then
  npm install -g "npm@${NPM_VER}"
fi

# Cloudflare の CLI（cf）。ステージングの記録を読む時などに使う。
# 中の workerd が入れた後に走らせる処理は npm が止める。cf dev で手元に Worker を動かす時だけ要る
if [ "$(cf --version 2>/dev/null || true)" != "$CF_VER" ]; then
  npm install -g "cf@${CF_VER}"
fi
CF_BIN="$(npm prefix -g)/bin/cf"
if [ -x "$CF_BIN" ]; then ln -sf "$CF_BIN" "$BIN/"; fi

# 依存を lock ファイルどおりに入れる
cd "$ROOT"
npm ci

# フォントを使う文字だけに絞る時（scripts/subset-fonts.py）に使う。
# OS の Python に入れるのを pip が断る環境（PEP 668）でも入るようにする。
# ふだんの開発には要らないので、入らなくても知らせるだけで続ける
PIP_BREAK_SYSTEM_PACKAGES=1 PIP_ROOT_USER_ACTION=ignore python3 -m pip install -q --disable-pip-version-check "fonttools==${FONTTOOLS_VER}" "brotli==${BROTLI_VER}" \
  || echo "fonttools と brotli を入れられなかった（フォントを絞る時だけ要る）" >&2
