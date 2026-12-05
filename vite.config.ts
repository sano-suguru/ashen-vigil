import { defineConfig } from 'vite';

// どこに置いても（サブパスでも、ファイルとして開いても）動くよう、相対パスで出力する。
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
});
