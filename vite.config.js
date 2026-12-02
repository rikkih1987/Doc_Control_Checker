import { execFileSync } from 'node:child_process';
import { defineConfig } from 'vite';

function commitId() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

export default defineConfig(({ command }) => ({
  base: './',
  define: {
    __BUILD_INFO__: JSON.stringify(command === 'build'
      ? { commit: commitId(), date: new Date().toISOString().slice(0, 10) }
      : { commit: '', date: '' }),
  },
}));
