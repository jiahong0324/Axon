import katex from 'katex'
import 'katex/dist/katex.min.css'
import DOMPurify from 'dompurify'

function sanitizeHref(rawUrl = '') {
  const trimmed = String(rawUrl).trim()
  if (/^(https?:\/\/|mailto:|\/|#)/i.test(trimmed)) {
    return trimmed
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
  }
  return '#'
}

function sanitizeHtml(html) {
  if (typeof window === 'undefined' || !DOMPurify || typeof DOMPurify.sanitize !== 'function') {
    return html
  }
  return DOMPurify.sanitize(html, {
    ADD_ATTR: ['target', 'rel', 'aria-hidden'],
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'button', 'style'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur']
  })
}

export function markdownToHtml(text = '') {
  if (!text) return ''

  const mathBlocks = []
  const codeBlocks = []
  const inlineCodes = []
  let processed = String(text)

  const escapeHtml = (str = '') => String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

  const renderCodeCard = (lang, code) => {
    const safeLang = escapeHtml((lang || '').trim())
    const escapedCode = escapeHtml(code)
    return `
      <div class="ai-code-card my-3.5 overflow-hidden rounded-xl border border-slate-700/80 bg-slate-950 shadow-md">
        ${safeLang ? `<div class="flex items-center justify-between border-b border-slate-800/80 bg-slate-900/90 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-purple-300"><span>${safeLang}</span></div>` : ''}
        <pre class="overflow-x-auto p-3.5 text-xs md:text-sm font-mono leading-relaxed text-slate-200"><code>${escapedCode}</code></pre>
      </div>
    `
  }

  // 1. Extract fenced code blocks FIRST (including unclosed trailing fences during streaming)
  //    so code containing $, *, or markdown syntax is never corrupted by math/inline formatters.
  processed = processed.replace(/```([\w+-]*)\r?\n?([\s\S]*?)```/g, (_, lang, code) => {
    codeBlocks.push(renderCodeCard(lang, code))
    return `___CODE_BLOCK_${codeBlocks.length - 1}___`
  })
  processed = processed.replace(/```([\w+-]*)\r?\n([\s\S]+)$/, (_, lang, code) => {
    codeBlocks.push(renderCodeCard(lang, code))
    return `___CODE_BLOCK_${codeBlocks.length - 1}___`
  })

  // 2. Extract inline code spans BEFORE math & bold/italic so `*`, `**`, and `$` inside code stay literal
  processed = processed.replace(/`([^`\n]+)`/g, (_, code) => {
    inlineCodes.push(`<code class="bg-slate-800 text-purple-300 px-1.5 py-0.5 rounded text-xs font-mono border border-slate-700/60">${escapeHtml(code)}</code>`)
    return `___INLINE_CODE_${inlineCodes.length - 1}___`
  })

  // 3. Extract block math: \[ ... \] or $$ ... $$
  processed = processed.replace(/\\\[([\s\S]*?)\\\]|\$\$([\s\S]*?)\$\$/g, (match, g1, g2) => {
    let formula = (g1 !== undefined ? g1 : g2).trim()
    if (!formula) return match
    if (formula.includes('\\\\') && !formula.includes('\\begin{')) {
      formula = `\\begin{aligned} ${formula} \\end{aligned}`
    }
    try {
      const html = katex.renderToString(formula, { displayMode: true, throwOnError: false })
      mathBlocks.push(`<div class="my-3 overflow-x-auto">${html}</div>`)
      return `___MATH_BLOCK_${mathBlocks.length - 1}___`
    } catch (e) {
      return match
    }
  })

  // 4. Extract inline math: \( ... \) or $...$ (avoiding currency like $50 ... $100)
  processed = processed.replace(/\\\(([\s\S]*?)\\\)|(?<!\\)\$(?!\s)(?!\d+(?:[.,]\d+)?\s+(?:and|or|to|for|per|off|more|less|is|are|was|were)\b)([^\$\n]+?)(?<!\s)\$/g, (match, g1, g2) => {
    const formula = (g1 !== undefined ? g1 : g2).trim()
    if (!formula) return match
    if (g1 === undefined) {
      // Reject obvious currency ranges or prose wrapped between two dollar prices
      if (/^\d+(?:[.,]\d+)?\s/.test(formula) && /\s/.test(formula) && !/[\\^_=<>+\-*/()]/.test(formula)) {
        return match
      }
      if (formula.split(/\s+/).length > 8 && !/[\\^_=]/.test(formula)) {
        return match
      }
    }
    try {
      const html = katex.renderToString(formula, { displayMode: false, throwOnError: false })
      mathBlocks.push(`<span class="inline-block">${html}</span>`)
      return `___MATH_BLOCK_${mathBlocks.length - 1}___`
    } catch (e) {
      return match
    }
  })

  // Helper for inline markdown formatting
  function formatInline(str = '') {
    return str
      .replace(/<br\s*\/?>/gi, '___LINE_BREAK___')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/___LINE_BREAK___/g, '<br class="my-1" />')
      .replace(/\*\*(.*?)\*\*/g, '<strong class="font-bold">$1</strong>')
      .replace(/\*(.*?)\*/g, '<em class="italic">$1</em>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => `<a href="${sanitizeHref(url)}" target="_blank" rel="noopener noreferrer" class="text-theme-400 underline hover:text-theme-300">${label}</a>`)
  }

  // Helper to parse table row cells
  function parseTableRow(line) {
    return line
      .split('|')
      .map(cell => cell.trim())
      .filter((cell, idx, arr) => {
        if (idx === 0 && cell === '') return false
        if (idx === arr.length - 1 && cell === '') return false
        return true
      })
  }

  // Helper to check if a line is a markdown table divider (| --- | --- |)
  function isDividerLine(str = '') {
    const trimmed = str.trim()
    return /^\s*\|?\s*[:\-]+(\s*\|\s*[:\-]+)+\s*\|?\s*$/.test(trimmed) || (!trimmed.replace(/[|\s\-:]/g, '') && trimmed.includes('-'))
  }

  // 4. Line-by-line / block parser
  const lines = processed.split('\n')
  const htmlLines = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    // Check for Markdown Table Block (requires divider line OR pipe-delimited rows with matching columns)
    const trimmedLine = line.trim()
    const nextTrimmed = i + 1 < lines.length ? lines[i + 1].trim() : ''
    const hasPipes = trimmedLine.includes('|') && parseTableRow(trimmedLine).length >= 2
    const nextIsDivider = nextTrimmed ? isDividerLine(nextTrimmed) : false
    const bothBracketedPipes = trimmedLine.startsWith('|') && nextTrimmed.startsWith('|') && parseTableRow(trimmedLine).length === parseTableRow(nextTrimmed).length

    if (hasPipes && (nextIsDivider || bothBracketedPipes)) {
      const headers = parseTableRow(line)
      const hasDivider = nextIsDivider
      i += hasDivider ? 2 : 1 // skip header and divider, or skip header only if divider was omitted

      const rows = []
      while (i < lines.length && lines[i].includes('|')) {
        if (!isDividerLine(lines[i])) {
          const rowCells = parseTableRow(lines[i])
          if (rowCells.length > 0) rows.push(rowCells)
        }
        i++
      }

      if (rows.length > 0) {
        const desktopTableHtml = `
        <div class="ai-table-wrapper hidden sm:block my-4 w-full max-w-full overflow-x-auto rounded-2xl border border-white/10 bg-[#0a101d] shadow-lg">
          <table class="ai-table w-full min-w-full border-collapse text-left text-xs md:text-sm">
            <thead class="border-b border-white/10 bg-blue-500/15 text-blue-300 text-[11px] md:text-xs font-bold uppercase tracking-wider">
              <tr>
                ${headers.map(h => `<th class="px-3 py-3 md:px-4 md:py-3.5 align-top break-words">${formatInline(h)}</th>`).join('')}
              </tr>
            </thead>
            <tbody class="divide-y divide-white/[0.06]">
              ${rows.map((row, rIdx) => `
                <tr class="transition-colors hover:bg-white/[0.05] ${rIdx % 2 === 1 ? 'bg-white/[0.015]' : ''}">
                  ${headers.map((_, colIdx) => {
                    const cellRaw = String(row[colIdx] || '').trim()
                    const shortCell = cellRaw.length > 0 && cellRaw.length <= 12 && !cellRaw.includes('\n')
                    return `<td class="px-3 py-3 md:px-4 md:py-3.5 align-top leading-relaxed text-slate-200 ${shortCell ? 'whitespace-nowrap' : 'break-words'}">${formatInline(row[colIdx] || '')}</td>`
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `

        const mobileCardsHtml = `
        <div class="ai-mobile-table-cards block sm:hidden space-y-3.5 my-3 w-full min-w-0">
          ${rows.map((row, rIdx) => {
            const title = row[0] || `Row ${rIdx + 1}`
            const titleHeader = headers[0] || ''
            
            let badge = ''
            let badgeColIdx = -1
            const detailsStartIndex = 1
            if (row.length >= 3 && row[2] && row[2].length <= 16 && !row[2].includes('. ')) {
              badge = row[2]
              badgeColIdx = 2
            } else if (row.length === 2 && row[1] && row[1].length <= 16 && !row[1].includes('. ')) {
              badge = row[1]
              badgeColIdx = 1
            }

            const details = headers.slice(detailsStartIndex).map((h, cIdx) => {
              const colIdx = cIdx + detailsStartIndex
              const val = row[colIdx]
              if (!val || colIdx === badgeColIdx) return ''
              return `
                <div class="flex flex-col gap-1 text-xs min-w-0 break-words">
                  <span class="font-bold text-blue-300 uppercase tracking-wider text-[10px] break-words">${formatInline(h)}</span>
                  <div class="text-slate-200 leading-relaxed break-words whitespace-normal">${formatInline(val)}</div>
                </div>`
            }).join('')

            return `
              <div class="rounded-2xl border border-white/10 bg-[#0e1626] p-4 shadow-lg space-y-3 w-full min-w-0 overflow-hidden break-words">
                <div class="flex items-start justify-between gap-2.5 pb-1 border-b border-white/10 min-w-0">
                  <div class="min-w-0 flex-1 break-words">
                    ${titleHeader ? `<div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">${formatInline(titleHeader)}</div>` : ''}
                    <div class="font-extrabold text-blue-400 text-sm leading-snug break-words">${formatInline(title)}</div>
                  </div>
                  ${badge ? `<span class="inline-flex shrink-0 max-w-[120px] truncate items-center rounded-full bg-blue-500/15 border border-blue-500/30 px-2.5 py-0.5 text-[11px] font-bold text-blue-300">${formatInline(badge)}</span>` : ''}
                </div>
                ${details ? `<div class="grid grid-cols-1 gap-2.5 pt-1.5 min-w-0 break-words">${details}</div>` : ''}
              </div>
            `
          }).join('')}
        </div>
      `

        htmlLines.push(desktopTableHtml + mobileCardsHtml)
        continue
      }
    }

    // Check for Headings
    if (/^######\s+(.*)$/.test(line)) {
      htmlLines.push(`<h6 class="font-heading text-xs font-semibold mt-3 mb-1">${formatInline(line.replace(/^######\s+/, ''))}</h6>`)
      i++
      continue
    }
    if (/^#####\s+(.*)$/.test(line)) {
      htmlLines.push(`<h5 class="font-heading text-sm font-semibold mt-3.5 mb-1.5">${formatInline(line.replace(/^#####\s+/, ''))}</h5>`)
      i++
      continue
    }
    if (/^####\s+(.*)$/.test(line)) {
      htmlLines.push(`<h4 class="ai-h4 font-heading text-sm md:text-base font-bold mt-4 mb-2">${formatInline(line.replace(/^####\s+/, ''))}</h4>`)
      i++
      continue
    }
    if (/^###\s+(.*)$/.test(line)) {
      htmlLines.push(`<h3 class="ai-h3 font-heading text-base md:text-lg font-bold mt-5 mb-2.5">${formatInline(line.replace(/^###\s+/, ''))}</h3>`)
      i++
      continue
    }
    if (/^##\s+(.*)$/.test(line)) {
      htmlLines.push(`<h2 class="ai-h2 font-heading text-lg md:text-xl font-bold text-white mt-6 mb-3 pb-2 border-b border-white/10">${formatInline(line.replace(/^##\s+/, ''))}</h2>`)
      i++
      continue
    }
    if (/^#\s+(.*)$/.test(line)) {
      htmlLines.push(`<h1 class="ai-h1 font-heading text-xl md:text-2xl font-extrabold text-white mt-6 mb-3">${formatInline(line.replace(/^#\s+/, ''))}</h1>`)
      i++
      continue
    }

    // Check for Horizontal Rules
    if (/^\s*([-*_]){3,}\s*$/.test(line)) {
      htmlLines.push(`<hr class="my-4 border-slate-700/80" />`)
      i++
      continue
    }

    // Check for Blockquotes
    if (/^>\s+(.*)$/.test(line)) {
      const bqLines = []
      while (i < lines.length && /^>\s+/.test(lines[i])) {
        bqLines.push(lines[i].replace(/^>\s+/, ''))
        i++
      }
      htmlLines.push(`<blockquote class="ai-blockquote my-3 border-l-4 border-purple-500 bg-purple-500/10 px-4 py-3 rounded-r-xl italic text-slate-200">${bqLines.map(l => formatInline(l)).join('<br />')}</blockquote>`)
      continue
    }

    // Check for Unordered Lists
    if (/^\s*[-*]\s+(.*)$/.test(line)) {
      const items = []
      while (i < lines.length && /^\s*[-*]\s+(.*)$/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''))
        i++
      }
      htmlLines.push(`<ul class="ai-ul my-3 list-disc pl-6 space-y-1.5">${items.map(item => `<li class="leading-relaxed">${formatInline(item)}</li>`).join('')}</ul>`)
      continue
    }

    // Check for Ordered Lists
    if (/^\s*\d+\.\s+(.*)$/.test(line)) {
      const items = []
      while (i < lines.length && /^\s*\d+\.\s+(.*)$/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''))
        i++
      }
      htmlLines.push(`<ol class="ai-ol my-3 list-decimal pl-6 space-y-1.5">${items.map(item => `<li class="leading-relaxed">${formatInline(item)}</li>`).join('')}</ol>`)
      continue
    }

    // Regular lines
    if (line.trim() === '') {
      htmlLines.push('<div class="h-2"></div>')
    } else {
      htmlLines.push(`<p class="my-1.5 leading-relaxed">${formatInline(line)}</p>`)
    }
    i++
  }

  let finalHtml = htmlLines.join('\n')

  // 5. Restore Code blocks
  codeBlocks.forEach((html, idx) => {
    finalHtml = finalHtml.split(`___CODE_BLOCK_${idx}___`).join(html)
  })

  // 6. Restore Inline code spans
  inlineCodes.forEach((html, idx) => {
    finalHtml = finalHtml.split(`___INLINE_CODE_${idx}___`).join(html)
  })

  // 7. Restore KaTeX math blocks
  mathBlocks.forEach((html, idx) => {
    finalHtml = finalHtml.split(`___MATH_BLOCK_${idx}___`).join(html)
  })

  return sanitizeHtml(finalHtml)
}
