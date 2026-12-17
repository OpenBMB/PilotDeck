import path from 'path'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'url'
import { getConnectableHost, normalizeLoopbackHost } from './shared/networkHosts.js'
import { isLocalAuthDisabled } from './shared/localAuth.js'
import { LEGACY_LIGHT_PRESETS, LIGHT_PRESETS } from '../apps/desktop/src/lightAppearance'
import { renderLoadingHtml } from '../apps/desktop/src/appearance'
import { startupLabels } from '../apps/desktop/src/startupPresentation'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const repoRoot = path.resolve(__dirname, '..')

// Public icons keep stable paths for installed PWAs and older clients. Give
// new references a shared content revision, including the unbundled worker.
function iconRevision() {
  const dir = path.join(__dirname, 'public')
  const hash = createHash('sha256')
  const icons = readdirSync(path.join(dir, 'icons')).filter(name => name.endsWith('.png')).sort()
  for (const file of ['manifest.json', 'favicon.svg', 'pilotdeck-icon-128.png', 'logo-256.png', ...icons.map(name => `icons/${name}`)]) {
    hash.update(file).update(readFileSync(path.join(dir, file)))
  }
  return hash.digest('hex').slice(0, 16)
}

export default defineConfig(({ mode }) => {
  // Load the single root .env and let exported shell vars override file values.
  const env = {
    ...loadEnv(mode, repoRoot, ''),
    ...process.env,
  }

  const configuredHost = env.HOST || '0.0.0.0'
  // if the host is not a loopback address, it should be used directly. 
  // This allows the vite server to EXPOSE all interfaces when the host 
  // is set to '0.0.0.0' or '::', while still using 'localhost' for browser 
  // URLs and proxy targets.
  const host = normalizeLoopbackHost(configuredHost)
  
  const proxyHost = env.PROXY_HOST || getConnectableHost(configuredHost)
  // TODO: Remove support for legacy PORT variables in all locations in a future major release, leaving only SERVER_PORT.
  const serverPort = env.SERVER_PORT || env.PORT || 3001
  const localNodeModules = (...segments) =>
    path.resolve(process.cwd(), 'node_modules', ...segments)
  // Keep this list to direct dependencies: pnpm does not expose transitive
  // packages at the root used by resolve.dedupe and optimizeDeps.include.
  const codeMirrorDependencies = [
    '@codemirror/lang-css',
    '@codemirror/lang-html',
    '@codemirror/lang-javascript',
    '@codemirror/lang-json',
    '@codemirror/lang-markdown',
    '@codemirror/lang-python',
    '@codemirror/language',
    '@codemirror/merge',
    '@codemirror/search',
    '@codemirror/state',
    '@codemirror/theme-one-dark',
    '@codemirror/view',
    '@replit/codemirror-minimap',
    '@uiw/react-codemirror',
  ]

  const disableLocalAuth = isLocalAuthDisabled(env.PILOTDECK_DISABLE_LOCAL_AUTH)
  const revision = iconRevision()
  const stampIcons = text => text.replaceAll('__PILOTDECK_ICONS__', revision)
  const pwaFiles = ['manifest.json', 'sw.js']
  const renderPwa = name => stampIcons(readFileSync(path.join(__dirname, 'public', name), 'utf8'))

  return {
    define: {
      'import.meta.env.VITE_PILOTDECK_ICONS': JSON.stringify(revision),
      'import.meta.env.VITE_PILOTDECK_VERSION': JSON.stringify(env.PILOTDECK_VERSION || JSON.parse(readFileSync(path.join(repoRoot, 'package.json'), 'utf8')).version),
      'import.meta.env.VITE_PILOTDECK_REQUEST_HEADERS': JSON.stringify(env.PILOTDECK_REQUEST_HEADERS || 'full'),
      'import.meta.env.VITE_DISABLE_LOCAL_AUTH': JSON.stringify(disableLocalAuth ? 'true' : 'false'),
    },
    plugins: [react(), {
      name: 'pilotdeck-public-icons',
      transformIndexHtml: stampIcons,
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const name = req.url?.split('?')[0].slice(1)
          if (!pwaFiles.includes(name)) return next()
          res.setHeader('Content-Type', name === 'sw.js' ? 'text/javascript' : 'application/manifest+json')
          res.setHeader('Cache-Control', 'no-cache')
          res.end(renderPwa(name))
        })
      },
      writeBundle({ dir }) {
        for (const name of pwaFiles) writeFileSync(path.join(dir, name), renderPwa(name))
      },
    }, {
      name: 'continuous-startup-shell',
      transformIndexHtml(html, context) {
        // Standalone component fixtures do not boot the application or dismiss
        // its startup shell. Only the application's HTML entry owns that shell.
        if (path.resolve(context.filename) !== path.join(__dirname, 'index.html')) return html;
        // The same shell is painted before the application bundle is evaluated.
        // Keep it outside React's root so phase changes never replace the frame.
        const page = renderLoadingHtml({ language: 'en', themeMode: 'system' }, true);
        const style = page.match(/<style>([\s\S]*?)<\/style>/)[1];
        const body = page.match(/<body[^>]*>([\s\S]*?)<\/body>/)[1];
        return html.replace('<div id="root"></div>', () => `<div id="pilotdeck-startup-shell"><style>${style}</style>${body}</div><div id="root"></div>`);
      },
    }, {
      name: 'appearance-first-paint',
      transformIndexHtml() {
        // Inline and synchronous: even a slow app bundle must not flash the
        // wrong canvas. Full validation and token application follow at boot.
        return [{ tag: 'script', injectTo: 'head-prepend', children: `
          try {
            var desktop = window.pilotdeckDesktop?.getAppearance?.();
            var mode = desktop?.themeMode || localStorage.getItem('themeMode') || localStorage.getItem('theme') || 'system';
            if (!['light', 'dark', 'system'].includes(mode)) mode = 'system';
            var dark = mode === 'dark' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
            document.documentElement.classList.toggle('dark', dark);
            document.documentElement.style.backgroundColor = dark ? '#23252b' : '#ffffff';
            var preference = desktop?.lightAppearance || JSON.parse(localStorage.getItem('pilotdeck-light-appearance-v1') || 'null');
            var presets = ${JSON.stringify({ ...LIGHT_PRESETS, ...LEGACY_LIGHT_PRESETS })};
            var background = preference?.preset === 'custom' ? preference.custom?.background : presets[preference?.preset]?.background;
            document.documentElement.style.backgroundColor = dark ? '#23252b' : /^#[0-9a-f]{6}$/i.test(background) ? background : '#ffffff';
          } catch (_) {}
        ` }];
      },
    }],
    resolve: {
      // Extensions and the React wrapper must share the same CodeMirror state
      // instance, including after dependency updates or a Vite cache rebuild.
      dedupe: ['react', 'react-dom', ...codeMirrorDependencies],
      alias: {
        react: localNodeModules('react'),
        'react-dom': localNodeModules('react-dom'),
        'react/jsx-runtime': localNodeModules('react', 'jsx-runtime.js'),
        'react/jsx-dev-runtime': localNodeModules('react', 'jsx-dev-runtime.js'),
      }
    },
    optimizeDeps: {
      // Pre-bundle the wrapper and extensions together to avoid mixing
      // optimized and source instances in development.
      include: codeMirrorDependencies,
    },
    server: {
      host,
      port: parseInt(env.VITE_PORT) || 5173,
      proxy: {
        '/api': `http://${proxyHost}:${serverPort}`,
        '/memory-dashboard': `http://${proxyHost}:${serverPort}`,
        '/ws': {
          target: `ws://${proxyHost}:${serverPort}`,
          ws: true,
          timeout: 0,
          proxyTimeout: 0,
        },
        '/shell': {
          target: `ws://${proxyHost}:${serverPort}`,
          ws: true,
          timeout: 0,
          proxyTimeout: 0,
        }
      }
    },
    // ooxml-ui ships code-split Web Workers; vite 7 rejects the default
    // 'iife' worker format for multi-chunk output, so build workers as ES.
    worker: {
      format: 'es',
    },
    build: {
      outDir: 'dist',
      manifest: true,
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        output: {
          manualChunks(id) {
            // Assign resolved package modules, including React's internal JSX
            // implementation. Assigning only its entry facade lets an editor
            // dependency capture that shared runtime and pull CodeMirror into startup.
            const modulePath = id.replaceAll('\\', '/')
            const vendorPackages = {
              'vendor-react': ['react', 'react-dom', 'react-router-dom'],
              'vendor-codemirror': [
                '@uiw/react-codemirror',
                '@codemirror/lang-css',
                '@codemirror/lang-html',
                '@codemirror/lang-javascript',
                '@codemirror/lang-json',
                '@codemirror/lang-markdown',
                '@codemirror/lang-python',
                '@codemirror/theme-one-dark'
              ],
              'vendor-xterm': ['@xterm/xterm', '@xterm/addon-fit', '@xterm/addon-clipboard', '@xterm/addon-webgl']
            }
            // OOXML office viewers: large packages loaded lazily only from the
            // document editor route. Keep them (and their private deps) out of
            // the startup bundles by pinning them to one lazy chunk.
            if (
              modulePath.includes('/node_modules/') &&
              /(ooxml-core|ooxml-ui|docx-core|docx-vanilla-viewer|xlsx-vanilla-viewer|pptx-vanilla-viewer|@christophervr\/)/.test(modulePath)
            ) {
              return 'vendor-office'
            }
            for (const [chunk, packages] of Object.entries(vendorPackages)) {
              if (packages.some(name => modulePath.includes(`/node_modules/${name}/`))) return chunk
            }
          }
        }
      }
    },
    test: {
      // Real Git integration cases share the host with large Node/jsdom graphs.
      // Bound Windows process pressure without changing per-test assertions.
      maxWorkers: process.platform === 'win32' ? 4 : undefined,
      projects: [
        {
          extends: true,
          test: {
            name: 'server',
            environment: 'node',
            include: ['server/**/*.{test,spec}.?(c|m)[jt]s?(x)'],
          },
        },
        {
          extends: true,
          test: {
            name: 'client',
            environment: 'jsdom',
            include: ['src/**/*.{test,spec}.?(c|m)[jt]s?(x)'],
          },
        },
      ],
      server: {
        deps: {
          inline: ['react', 'react-dom']
        }
      }
    }
  }
})
