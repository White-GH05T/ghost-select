// Builds the package into dist/:
//   ghost-select.js       ES module for bundlers and <script type="module">
//   ghost-select.min.js   script-tag build: window.GhostSelect + auto-init of [data-ghost-select]
//   ghost-select.css      styles and themes (also minified as ghost-select.min.css)
import { build } from 'esbuild';
import { copyFile, mkdir, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const banner = { js: `/*! ghostSelect v${pkg.version} | MIT | https://github.com/White-GH05T/ghost-select */`, css: `/*! ghostSelect v${pkg.version} | MIT */` };

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });

// the minified CSS is also bundled into the JS, so it can add its own styles when no stylesheet is loaded
const cssBuild = await build({ entryPoints: ['src/ghost-select.css'], bundle: true, minify: true, write: false, legalComments: 'none' });
const define = { __GS_CSS__: JSON.stringify(cssBuild.outputFiles[0].text.trim()) };

await Promise.all([
  build({ define, entryPoints: ['src/index.js'], bundle: true, format: 'esm', target: 'es2020', outfile: 'dist/ghost-select.js', banner, legalComments: 'none' }),
  build({ define, entryPoints: ['src/index.js'], bundle: true, format: 'esm', target: 'es2020', minify: true, outfile: 'dist/ghost-select.esm.min.js', banner, legalComments: 'none' }),
  build({ define, entryPoints: ['src/browser.js'], bundle: true, format: 'iife', target: 'es2020', minify: true, outfile: 'dist/ghost-select.min.js', banner, legalComments: 'none' }),
  build({ entryPoints: ['src/ghost-select.css'], bundle: true, minify: true, outfile: 'dist/ghost-select.min.css', banner, legalComments: 'none' }),
]);
await copyFile('src/ghost-select.css', 'dist/ghost-select.css');
console.log('built dist/');
