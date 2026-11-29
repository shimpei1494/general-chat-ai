import { defineConfig } from 'vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { nitro } from 'nitro/vite';

export default defineConfig({
  plugins: [tanstackStart(), nitro(), tailwindcss(), react()],
  server: { port: 3000 },
  // CopilotKitはJSの中でCSSを読み込むため、開発サーバーのSSRでもViteに変換させる
  // （外部モジュールのままだとNodeが.cssを読めずに落ちる）。
  ssr: { noExternal: [/^@copilotkit\//] },
});
