#!/bin/bash
# クラウドの作業場所（Claude Code のクラウド・Codex Cloud など）を整える。
# 各サービスの環境のセットアップスクリプトからは、これを呼ぶ一行だけにする（例：bash ashen-vigil/tools/cloud-setup.sh）。
# どこから呼ばれても、置き場所がどこでも動くように、パスはこのファイルの場所から辿る。何度流しても同じ結果になる。
set -euo pipefail

# 版を固定する（latest だと作り直すたびにふるまいが変わりうる）。Node は .nvmrc の版に合わせる
NODE_VER=v26.13.1
NPM_VER=12.2.3
CF_VER=1.0.0

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="${HOME:-/root}/.local/bin"
mkdir -p "$BIN"
export PATH="$BIN:$PATH"

# Node：同じ版がもう入っていれば入れ直さない
if [ "$(node -v 2>/dev/null || true)" != "$NODE_VER" ]; then
  NODE_DIR="/opt/node-${NODE_VER}-linux-x64"
  if [ ! -x "$NODE_DIR/bin/node" ]; then
    curl -fsSL "https://nodejs.org/dist/${NODE_VER}/node-${NODE_VER}-linux-x64.tar.xz" | tar -xJ -C /opt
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
