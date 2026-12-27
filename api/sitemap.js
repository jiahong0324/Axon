import { getServiceSupabase } from './_security.js'

const DOMAIN = 'https://axon-com.vercel.app'

const STATIC_ROUTES = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/helo', changefreq: 'weekly', priority: '0.8' },
  { path: '/blog', changefreq: 'daily', priority: '0.9' },
  { path: '/faq', changefreq: 'weekly', priority: '0.7' },
  { path: '/contact', changefreq: 'monthly', priority: '0.6' },
  { path: '/terms', changefreq: 'monthly', priority: '0.5' },
  { path: '/privacy', changefreq: 'monthly', priority: '0.5' },
  { path: '/login', changefreq: 'monthly', priority: '0.6' },
  { path: '/register', changefreq: 'monthly', priority: '0.7' }
]

const FALLBACK_BLOG_SLUGS = [
  'how-to-plan-productive-study-week',
  '5-ways-avoid-missing-assignment-deadlines',
  'how-to-prepare-for-exams-without-last-minute-stress'
]

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function toDateOnly(value, fallback) {
  if (!value) return fallback
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return fallback
  return d.toISOString().slice(0, 10)
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).send('Method not allowed')
  }

  const today = new Date().toISOString().slice(0, 10)
  const blogEntries = new Map()
  FALLBACK_BLOG_SLUGS.forEach(slug => {
    blogEntries.set(slug, today)
  })

  try {
    const supabase = getServiceSupabase()
    if (supabase) {
      const { data } = await supabase
        .from('blog_posts')
        .select('slug, updated_at, created_at, is_published')
        .eq('is_published', true)
        .limit(200)

      if (Array.isArray(data)) {
        data.forEach(post => {
          if (post?.slug) {
            blogEntries.set(post.slug, toDateOnly(post.updated_at || post.created_at, today))
          }
        })
      }
    }
  } catch (_) {
    // Gracefully serve static routes + fallback blog slugs
  }

  const urlNodes = [
    ...STATIC_ROUTES.map(r => `  <url>
    <loc>${escapeXml(`${DOMAIN}${r.path}`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${r.changefreq}</changefreq>
    <priority>${r.priority}</priority>
  </url>`),
    ...Array.from(blogEntries.entries()).map(([slug, lastmod]) => `  <url>
    <loc>${escapeXml(`${DOMAIN}/blog/${slug}`)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>`)
  ]

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlNodes.join('\n')}
</urlset>
`

  res.setHeader('Content-Type', 'application/xml; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400')
  return res.status(200).send(xml)
}
