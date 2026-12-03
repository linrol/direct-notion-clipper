import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const root = resolve(__dirname, '..');
const distDir = resolve(root, 'dist');

async function buildExtension() {
  console.log('1/4 Building Popup & Options UI...');
  await build({
    configFile: resolve(root, 'vite.config.ts'),
    root,
    logLevel: 'info',
  });

  console.log('2/4 Building Background Service Worker (ESM bundle)...');
  await build({
    configFile: false,
    root,
    logLevel: 'info',
    build: {
      outDir: distDir,
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: resolve(root, 'src/background/index.ts'),
        formats: ['es'],
        fileName: () => 'background.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  console.log('3/4 Building Content Script (IIFE bundle)...');
  await build({
    configFile: false,
    root,
    logLevel: 'info',
    plugins: [react()],
    build: {
      outDir: distDir,
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: resolve(root, 'src/content/index.ts'),
        name: 'DirectClipContent',
        formats: ['iife'],
        fileName: () => 'content.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  console.log('4/4 Copying manifest.json and icons...');
  const publicManifest = resolve(root, 'public/manifest.json');
  const distManifest = resolve(distDir, 'manifest.json');
  const manifestRaw = readFileSync(publicManifest, 'utf-8');
  const manifestObj = JSON.parse(manifestRaw);
  writeFileSync(distManifest, JSON.stringify(manifestObj, null, 2) + '\n', 'utf-8');

  const iconsSrc = resolve(root, 'public/icons');
  const iconsDest = resolve(distDir, 'icons');
  if (existsSync(iconsSrc)) {
    mkdirSync(iconsDest, { recursive: true });
    cpSync(iconsSrc, iconsDest, { recursive: true });
  }

  // Verify required MV3 outputs exist
  const requiredFiles = [
    'manifest.json',
    'popup.html',
    'options.html',
    'background.js',
    'content.js',
    'icons/icon16.png',
    'icons/icon48.png',
    'icons/icon128.png',
  ];

  const missing = requiredFiles.filter((f) => !existsSync(resolve(distDir, f)));
  if (missing.length > 0) {
    throw new Error(`Build verification failed. Missing files in dist/: ${missing.join(', ')}`);
  }

  console.log('DirectClip MV3 extension built successfully -> dist/');
}

buildExtension().catch((err) => {
  console.error(err);
  process.exit(1);
});
