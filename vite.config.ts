import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';
import { attachSandboxMiddleware } from './server/codeSandboxRunner.ts';
import { attachLlmInterviewMiddleware } from './server/llmInterviewEngine.ts';

function codeSandboxPlugin(): Plugin {
  return {
    name: 'interviewiq-code-sandbox',
    configureServer(server) {
      attachSandboxMiddleware(server.middlewares);
      attachLlmInterviewMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachSandboxMiddleware(server.middlewares);
      attachLlmInterviewMiddleware(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), codeSandboxPlugin()],
  preview: {
    allowedHosts: true,
  },
});
