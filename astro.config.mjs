import fs from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import mdx from '@astrojs/mdx'
import sitemap from '@astrojs/sitemap'
import svelte from '@astrojs/svelte'
import Compress, { Default as CompressDefaults } from 'astro-compress'
import icon from 'astro-icon'
import { defineConfig } from 'astro/config'
import rehypeAutolinkHeadings from 'rehype-autolink-headings'
import rehypeComponents from 'rehype-components'
import rehypeKatex from 'rehype-katex'
import rehypeSlug from 'rehype-slug'
import remarkDirective from 'remark-directive'
import remarkGithubAdmonitionsToDirectives from 'remark-github-admonitions-to-directives'
import remarkMath from 'remark-math'
import remarkSectionize from 'remark-sectionize'
import {
  extractEmbeddedVideoMeta,
  galleryItems,
  videoMetaBySrc,
} from './src/lib/video-catalog.ts'
import {
  rehypeBasePath,
  withBasePath,
} from './src/plugins/rehype-base-path.mjs'
import { AdmonitionComponent } from './src/plugins/rehype-component-admonition.mjs'
import { GithubCardComponent } from './src/plugins/rehype-component-github-card.mjs'
import { parseDirectiveNode } from './src/plugins/remark-directive-rehype.js'
import { remarkExcerpt } from './src/plugins/remark-excerpt.js'
import { remarkReadingTime } from './src/plugins/remark-reading-time.mjs'

function manualClientChunks(id) {
  if (!id.includes('node_modules')) return undefined
  if (id.includes('/three/')) return 'vendor-three'
  if (id.includes('photoswipe')) return 'vendor-photoswipe'
  if (id.includes('marked') || id.includes('markdown-it'))
    return 'vendor-markdown'
  if (id.includes('katex')) return 'vendor-katex'
  if (id.includes('overlayscrollbars')) return 'vendor-overlayscrollbars'
  return 'vendor'
}

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const cnamePath = join(__dirname, 'CNAME')

let basePath = '/'
let siteUrl = 'https://ainek.io'
const explicitSiteUrl = process.env.SITE_URL
const explicitBasePath = process.env.SITE_BASE

if (explicitSiteUrl) {
  siteUrl = explicitSiteUrl
  basePath = explicitBasePath || '/'
} else {
  let customDomain = null
  if (fs.existsSync(cnamePath)) {
    const cnameContent = fs.readFileSync(cnamePath, 'utf-8').trim()
    if (cnameContent) {
      customDomain = cnameContent
      siteUrl = `https://${customDomain}`
    }
  }
  const GITHUB_REPOSITORY = process.env.GITHUB_REPOSITORY
  if (GITHUB_REPOSITORY && !customDomain) {
    const [username, repo] = GITHUB_REPOSITORY.split('/')
    siteUrl = `https://${username}.github.io`
    basePath = `/${repo}/`
  }
}

const htmlMinifierDefaults = CompressDefaults.HTML['html-minifier-terser']

function toSitemapVideo(meta, origin) {
  return {
    thumbnail_loc: new URL(withBasePath(meta.poster, basePath), origin).href,
    title: meta.title,
    description: meta.caption,
    content_loc: new URL(withBasePath(meta.src, basePath), origin).href,
    duration: meta.duration,
    publication_date: `${meta.date}T00:00:00Z`,
  }
}

function loadPostSeoMap(postsDir, origin) {
  const map = new Map()
  let maxTimestamp = new Date('2026-11-06T00:00:00.000Z').getTime()

  function walk(dir, prefix = '') {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        walk(join(dir, entry.name), `${prefix}${entry.name}/`)
      } else if (/\.(md|mdx)$/.test(entry.name)) {
        const raw = fs.readFileSync(join(dir, entry.name), 'utf8')
        const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)
        const fm = fmMatch?.[1] || ''
        if (/^draft:\s*true\b/m.test(fm)) continue
        const body = fmMatch ? raw.slice(fmMatch[0].length) : raw
        const title = (fm.match(/^title:\s*([^\r\n]+)/m)?.[1] || '')
          .trim()
          .replace(/^['"]|['"]$/g, '')
        const cover = (fm.match(/^image:\s*([^\r\n]+)/m)?.[1] || '')
          .trim()
          .replace(/^['"]|['"]$/g, '')
        const updated = fm.match(/^updated:\s*([^\r\n]+)/m)?.[1]?.trim()
        const published = fm.match(/^published:\s*([^\r\n]+)/m)?.[1]?.trim()
        const slug =
          `${prefix}${entry.name.replace(/\.(md|mdx)$/, '')}`.toLowerCase()
        const dateStr = (updated || published || '2026-11-06').replace(
          /^['"]|['"]$/g,
          '',
        )
        const parsed = new Date(dateStr)

        const videos = extractEmbeddedVideoMeta(body).map(meta =>
          toSitemapVideo(meta, origin),
        )

        const images = []
        if (cover && cover.startsWith('/')) {
          images.push({
            url: new URL(withBasePath(cover, basePath), origin).href,
            ...(title ? { title } : {}),
          })
        }

        const lastmod = !Number.isNaN(parsed.getTime())
          ? parsed.toISOString()
          : undefined
        if (
          !Number.isNaN(parsed.getTime()) &&
          parsed.getTime() > maxTimestamp
        ) {
          maxTimestamp = parsed.getTime()
        }

        map.set(`/posts/${slug}/`, { lastmod, videos, images })
      }
    }
  }
  walk(postsDir)
  return { map, latestLastmod: new Date(maxTimestamp).toISOString() }
}

const { map: postSeoMap, latestLastmod } = loadPostSeoMap(
  join(__dirname, 'src/content/posts'),
  siteUrl,
)
const galleryVideos = galleryItems
  .filter(item => item.src && videoMetaBySrc.has(item.src))
  .map(item => toSitemapVideo(videoMetaBySrc.get(item.src), siteUrl))
const galleryImages = galleryItems
  .filter(item => Array.isArray(item.variants) && item.variants.length > 0)
  .map(item => ({
    url: new URL(
      withBasePath(item.variants[item.variants.length - 1].src, basePath),
      siteUrl,
    ).href,
    title: item.title,
    caption: item.caption,
  }))
const homeFeaturedVideo = videoMetaBySrc.has(
  '/gallery/ainekio-v2-neural-walk-first-run.mp4',
)
  ? [
      toSitemapVideo(
        videoMetaBySrc.get('/gallery/ainekio-v2-neural-walk-first-run.mp4'),
        siteUrl,
      ),
    ]
  : []

function loadRedirectsRules() {
  const redirectsPath = join(__dirname, 'public', '_redirects')
  if (!fs.existsSync(redirectsPath)) return []
  return fs
    .readFileSync(redirectsPath, 'utf8')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
    .map(line => {
      const [from, to, statusRaw] = line.split(/\s+/)
      const status = Number(statusRaw) || 301
      return { from, to, status }
    })
    .filter(rule => rule.from && rule.to)
}

function matchRedirectRule(pathname, rules) {
  for (const rule of rules) {
    if (rule.from === pathname) return rule
    if (rule.from.endsWith('/*')) {
      const prefix = rule.from.slice(0, -1)
      if (pathname.startsWith(prefix)) return rule
    }
  }
  return null
}

function listPublicRelPaths(publicDir) {
  const known = new Set()
  if (!fs.existsSync(publicDir)) return known
  for (const entry of fs.readdirSync(publicDir, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue
    const full = join(entry.parentPath || entry.path, entry.name)
    known.add(full.slice(publicDir.length).replace(/\\/g, '/'))
  }
  return known
}

function createPagesParityMiddleware({ serveDevSitemap, server = null }) {
  const publicDir = resolve(__dirname, 'public')
  const distDir = join(__dirname, 'dist')
  const devStaticRoutes = [
    '/',
    '/about/',
    '/archive/',
    '/changelog/',
    '/gallery/',
    '/updates/',
  ]
  const knownPublicFiles = server ? listPublicRelPaths(publicDir) : null

  return (req, res, next) => {
    if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
      return next()
    }

    const host = req.headers.host || 'localhost'
    let parsed
    try {
      parsed = new URL(req.url, `http://${host}`)
    } catch {
      return next()
    }

    const { pathname, search } = parsed

    // Ignore Vite/Astro internal endpoints (including /_image, /_astro, /@fs, etc.)
    if (
      pathname.startsWith('/@') ||
      pathname.startsWith('/_') ||
      pathname.startsWith('/src/') ||
      pathname.startsWith('/node_modules/')
    ) {
      return next()
    }

    // 1. Honor public/_redirects (Cloudflare Pages parity)
    const rules = loadRedirectsRules()
    const matched = matchRedirectRule(pathname, rules)
    if (matched) {
      res.statusCode = matched.status
      res.setHeader('Location', matched.to)
      res.end()
      return
    }

    // 2. Serve sitemap XML in astro dev (where @astrojs/sitemap doesn't emit files)
    if (
      serveDevSitemap &&
      (pathname === '/sitemap-index.xml' || pathname === '/sitemap-0.xml')
    ) {
      const builtFile = join(distDir, pathname.slice(1))
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/xml; charset=utf-8')
      if (fs.existsSync(builtFile)) {
        res.end(
          req.method === 'HEAD'
            ? undefined
            : fs.readFileSync(builtFile, 'utf8'),
        )
        return
      }
      const origin = `http://${host}`
      if (pathname === '/sitemap-index.xml') {
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>${origin}/sitemap-0.xml</loc></sitemap></sitemapindex>\n`
        res.end(req.method === 'HEAD' ? undefined : xml)
        return
      }
      const urls = [...devStaticRoutes, ...postSeoMap.keys()].sort()
      const entries = urls
        .map(route => {
          const lastmod = postSeoMap.get(route)?.lastmod || latestLastmod
          return `<url><loc>${origin}${route}</loc><lastmod>${lastmod}</lastmod></url>`
        })
        .join('')
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</urlset>\n`
      res.end(req.method === 'HEAD' ? undefined : xml)
      return
    }

    // 2b. Register newly added public/ assets in dev (`public/` is excluded from
    // Vite's 300ms polling watcher, so Vite's initial publicFiles Set misses files
    // generated by `pnpm prepare:gallery` while `astro dev` is already running).
    if (server && knownPublicFiles && !pathname.endsWith('/')) {
      let decodedPathname = pathname
      if (pathname.includes('%')) {
        try {
          decodedPathname = decodeURIComponent(pathname)
        } catch {}
      }
      if (!knownPublicFiles.has(decodedPathname)) {
        const resolvedCandidate = resolve(publicDir, `.${decodedPathname}`)
        if (
          resolvedCandidate.startsWith(`${publicDir}${sep}`) &&
          fs.existsSync(resolvedCandidate) &&
          fs.statSync(resolvedCandidate).isFile()
        ) {
          knownPublicFiles.add(decodedPathname)
          server.watcher.emit('add', resolvedCandidate)
          setTimeout(next, 25)
          return
        }
      }
    }

    // 3. Normalize missing trailing slashes on extensionless routes
    const lastSegment = pathname.split('/').pop() || ''
    if (
      pathname !== '/' &&
      !pathname.endsWith('/') &&
      !lastSegment.includes('.')
    ) {
      const publicCandidate = join(publicDir, pathname.slice(1))
      if (
        !fs.existsSync(publicCandidate) ||
        fs.statSync(publicCandidate).isDirectory()
      ) {
        res.statusCode = 301
        res.setHeader('Location', `${pathname}/${search}`)
        res.end()
        return
      }
    }

    next()
  }
}

function cloudflarePagesParityPlugin() {
  return {
    name: 'ainekio-cloudflare-pages-parity',
    configureServer(server) {
      const handle = createPagesParityMiddleware({
        serveDevSitemap: true,
        server,
      })
      // Prepend after Astro registers its middleware so redirects and trailing-slash
      // normalization run before Astro's trailingSlash: 'always' 404 check.
      return () => {
        server.middlewares.stack.unshift({ route: '', handle })
      }
    },
    configurePreviewServer(server) {
      const handle = createPagesParityMiddleware({ serveDevSitemap: false })
      return () => {
        server.middlewares.stack.unshift({ route: '', handle })
      }
    },
  }
}

export default defineConfig({
  site: siteUrl,
  base: basePath,
  trailingSlash: 'always',
  integrations: [
    icon({
      include: {
        'material-symbols': ['*'],
        'fa6-brands': ['*'],
        'fa6-regular': ['*'],
        'fa6-solid': ['*'],
      },
    }),
    svelte(),
    sitemap({
      filter: page => {
        const rawPathname = new URL(page).pathname
        const pathname =
          basePath !== '/' && rawPathname.startsWith(basePath)
            ? `/${rawPathname.slice(basePath.length)}`
            : rawPathname
        return !(
          pathname === '/404/' ||
          pathname === '/404.html' ||
          pathname.startsWith('/social/') ||
          pathname.startsWith('/archive/tag/') ||
          pathname.startsWith('/archive/category/') ||
          pathname === '/rss.xml' ||
          pathname === '/llms.txt' ||
          pathname === '/llms-full.txt'
        )
      },
      serialize: item => {
        const rawPathname = new URL(item.url).pathname
        const pathname =
          basePath !== '/' && rawPathname.startsWith(basePath)
            ? `/${rawPathname.slice(basePath.length)}`
            : rawPathname
        const normalized = pathname.toLowerCase()
        const postSeo = postSeoMap.get(normalized)

        let videos = postSeo?.videos
        let images = postSeo?.images
        if (normalized === '/') {
          videos = homeFeaturedVideo
        } else if (normalized === '/gallery/') {
          videos = galleryVideos
          images = galleryImages
        }

        return {
          ...item,
          lastmod: postSeo?.lastmod || latestLastmod,
          ...(videos && videos.length > 0 ? { video: videos } : {}),
          ...(images && images.length > 0 ? { img: images } : {}),
        }
      },
    }),
    Compress({
      CSS: false,
      Image: false,
      HTML: {
        'html-minifier-terser': {
          collapseWhitespace: false,
          ignoreCustomComments: [
            /^\s*$/,
            ...htmlMinifierDefaults.ignoreCustomComments,
          ],
          sortClassName: false,
        },
      },
    }),
    mdx(),
  ],
  markdown: {
    remarkPlugins: [
      remarkMath,
      remarkReadingTime,
      remarkExcerpt,
      remarkGithubAdmonitionsToDirectives,
      remarkDirective,
      remarkSectionize,
      parseDirectiveNode,
    ],
    rehypePlugins: [
      [rehypeBasePath, { base: basePath }],
      rehypeKatex,
      rehypeSlug,
      [
        rehypeComponents,
        {
          components: {
            github: GithubCardComponent,
            note: (x, y) => AdmonitionComponent(x, y, 'note'),
            tip: (x, y) => AdmonitionComponent(x, y, 'tip'),
            important: (x, y) => AdmonitionComponent(x, y, 'important'),
            caution: (x, y) => AdmonitionComponent(x, y, 'caution'),
            warning: (x, y) => AdmonitionComponent(x, y, 'warning'),
          },
        },
      ],
      [
        rehypeAutolinkHeadings,
        {
          behavior: 'append',
          properties: {
            className: ['anchor'],
          },
          content: {
            type: 'element',
            tagName: 'span',
            properties: {
              className: ['anchor-icon'],
              'data-pagefind-ignore': true,
            },
            children: [
              {
                type: 'text',
                value: '#',
              },
            ],
          },
        },
      ],
    ],
  },
  vite: {
    plugins: [cloudflarePagesParityPlugin()],
    server: {
      watch: {
        ignored: ['**/media-originals/**', '**/dist/**', '**/public/**'],
        usePolling: true,
        interval: 300,
      },
    },
    ssr: {
      noExternal: [/^@fontsource/, 'katex'],
    },
    optimizeDeps: {
      include: ['overlayscrollbars', 'photoswipe', 'photoswipe/lightbox'],
    },
    build: {
      chunkSizeWarningLimit: 550,
      rollupOptions: {
        output: {
          manualChunks: manualClientChunks,
        },
      },
    },
  },
})
