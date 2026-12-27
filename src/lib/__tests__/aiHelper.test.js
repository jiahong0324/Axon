import { describe, it, expect } from 'vitest'
import { markdownToHtml } from '../markdown.js'
import { stripStreamingActionTags } from '../actions/parser.js'
import { createThinkFilter } from '../../../api/groq.js'

describe('markdownToHtml AI rendering edge cases', () => {
  it('preserves $ and $$ inside fenced code blocks without KaTeX corruption', () => {
    const md = '```bash\necho $HOME && echo $$ && x=1\n```'
    const html = markdownToHtml(md)
    expect(html).toContain('ai-code-card')
    expect(html).toContain('echo $HOME')
    expect(html).not.toContain('katex')
  })

  it('preserves * and $ inside inline code spans', () => {
    const md = 'Use `a * b * c` and `$HOME` with **bold** text.'
    const html = markdownToHtml(md)
    expect(html).toContain('<code')
    expect(html).toContain('a * b * c')
    expect(html).toContain('$HOME')
    expect(html).toContain('<strong class="font-bold">bold</strong>')
    expect(html).not.toContain('<em>')
  })

  it('renders unclosed streaming fenced code blocks cleanly as a code card', () => {
    const md = 'Here is the function:\n```js\nconst total = 1 + 2;'
    const html = markdownToHtml(md)
    expect(html).toContain('ai-code-card')
    expect(html).toContain('const total = 1 + 2;')
  })

  it('does not corrupt currency amounts while still rendering real math', () => {
    const md = 'It costs $50 and $100, and the formula is $x^2 + 1$.'
    const html = markdownToHtml(md)
    expect(html).toContain('$50 and $100')
    expect(html).toContain('katex')
  })

  it('does not turn plain pipe-separated lines into tables without divider or bracketed pipes', () => {
    const md = 'Daily Targets: 2000 kcal | Protein: 120g\nStatus: Active | Streak: 5 days'
    const html = markdownToHtml(md)
    expect(html).not.toContain('<table')
  })

  it('keeps duplicate TBA values in mobile table cards instead of dropping them', () => {
    const md = [
      '| COURSE | DAY | VENUE | LECTURER |',
      '| --- | --- | --- | --- |',
      '| Math | Monday | TBA | TBA |'
    ].join('\n')
    const html = markdownToHtml(md)
    expect(html).toContain('ai-table')
    expect(html).toContain('ai-mobile-table-cards')
    // Lecturer column should still appear in mobile card even though Venue badge is also TBA
    expect(html).toContain('LECTURER')
  })
})

describe('stripStreamingActionTags', () => {
  it('strips complete, unclosed, and partial streaming action tags', () => {
    expect(stripStreamingActionTags('Done!\n<axon_action>{"type":"add_class"}</axon_action>')).toBe('Done!')
    expect(stripStreamingActionTags('Done!\n<axon_action>{"type":"add_')).toBe('Done!')
    expect(stripStreamingActionTags('Done!\n<axon_ac')).toBe('Done!')
    expect(stripStreamingActionTags('Done!\n<ax')).toBe('Done!')
    expect(stripStreamingActionTags('Done!\n<a')).toBe('Done!')
    expect(stripStreamingActionTags('Done!\n<')).toBe('Done!')
  })

  it('preserves ordinary math comparisons like a < b', () => {
    expect(stripStreamingActionTags('Ensure a < b before sorting')).toBe('Ensure a < b before sorting')
  })
})

describe('createThinkFilter chunk boundary handling', () => {
  it('strips <think>...</think> even when split character-by-character across chunks', () => {
    const input = 'Hello <think>secret reasoning <not a tag></think> world!'
    let out = ''
    const filter = createThinkFilter(chunk => { out += chunk })
    for (const ch of input) {
      filter.push(ch)
    }
    filter.flush()
    expect(out).toBe('Hello  world!')
  })

  it('preserves normal < characters and flushes trailing non-tag text', () => {
    let out = ''
    const filter = createThinkFilter(chunk => { out += chunk })
    filter.push('Check x < ')
    filter.push('10 and y <t')
    filter.flush()
    expect(out).toBe('Check x < 10 and y <t')
  })
})
