/** Page templates as Tiptap JSON (the .ocnote format). Shown on empty pages. */

type Node = Record<string, unknown>

const text = (t: string): Node => ({ type: 'text', text: t })
const h = (level: number, t: string): Node => ({
  type: 'heading',
  attrs: { level },
  content: [text(t)]
})
const p = (t = ''): Node => ({ type: 'paragraph', ...(t && { content: [text(t)] }) })
const ul = (...items: string[]): Node => ({
  type: 'bulletList',
  content: items.map((i) => ({ type: 'listItem', content: [p(i)] }))
})
const tasks = (...items: string[]): Node => ({
  type: 'taskList',
  content: items.map((i) => ({ type: 'taskItem', attrs: { checked: false }, content: [p(i)] }))
})
const table = (head: string[], ...rows: string[][]): Node => ({
  type: 'table',
  content: [
    { type: 'tableRow', content: head.map((c) => ({ type: 'tableHeader', content: [p(c)] })) },
    ...rows.map((r) => ({
      type: 'tableRow',
      content: r.map((c) => ({ type: 'tableCell', content: [p(c)] }))
    }))
  ]
})
const quote = (t: string): Node => ({ type: 'blockquote', content: [p(t)] })
const doc = (...content: Node[]) => ({ type: 'doc', content })

export interface PageTemplate {
  id: string
  icon: string
  title: () => string
  hint: () => string
  content: () => ReturnType<typeof doc>
}

export function pageTemplates($gettext: (s: string) => string): PageTemplate[] {
  return [
    {
      id: 'meeting',
      icon: 'team',
      title: () => $gettext('Meeting notes'),
      hint: () => $gettext('Agenda, decisions, tasks'),
      content: () =>
        doc(
          table([$gettext('Date'), $gettext('Participants')], ['', '']),
          h(2, $gettext('Agenda')),
          ul('', ''),
          h(2, $gettext('Decisions')),
          ul(''),
          h(2, $gettext('Tasks')),
          tasks('')
        )
    },
    {
      id: 'decision',
      icon: 'scales-3',
      title: () => $gettext('Decision'),
      hint: () => $gettext('Options, pros and cons'),
      content: () =>
        doc(
          quote($gettext('What do we need to decide, and by when?')),
          h(2, $gettext('Options')),
          table(
            [$gettext('Option'), $gettext('Pros'), $gettext('Cons')],
            ['A', '', ''],
            ['B', '', '']
          ),
          h(2, $gettext('Decision')),
          p(),
          h(2, $gettext('Next steps')),
          tasks('')
        )
    },
    {
      id: 'project',
      icon: 'rocket',
      title: () => $gettext('Project overview'),
      hint: () => $gettext('Facts, milestones, team'),
      content: () =>
        doc(
          p($gettext('One sentence on what this project delivers and why.')),
          h(2, $gettext('Key facts')),
          ul($gettext('Goal: '), $gettext('Budget: '), $gettext('Deadline: ')),
          h(2, $gettext('Milestones')),
          table(
            [$gettext('Milestone'), $gettext('Date'), $gettext('Status')],
            ['', '', ''],
            ['', '', '']
          ),
          h(2, $gettext('Who to ask')),
          ul('')
        )
    },
    {
      id: 'howto',
      icon: 'guide',
      title: () => $gettext('How-to article'),
      hint: () => $gettext('Steps with pictures'),
      content: () =>
        doc(
          p($gettext('What you will achieve and what you need.')),
          h(2, $gettext('Steps')),
          {
            type: 'orderedList',
            content: ['', '', ''].map((i) => ({ type: 'listItem', content: [p(i)] }))
          },
          h(2, $gettext('Troubleshooting')),
          ul('')
        )
    },
    {
      id: 'policy',
      icon: 'shield-check',
      title: () => $gettext('Policy'),
      hint: () => $gettext('Validity, owner, review'),
      content: () =>
        doc(
          table([$gettext('Valid from'), $gettext('Owner'), $gettext('Next review')], ['', '', '']),
          h(2, $gettext('Purpose')),
          p(),
          h(2, $gettext('Rules')),
          ul('', ''),
          h(2, $gettext('Questions')),
          p()
        )
    },
    {
      id: 'status',
      icon: 'bar-chart-box',
      title: () => $gettext('Weekly status'),
      hint: () => $gettext('Progress and risks'),
      content: () =>
        doc(
          p($gettext('Overall: ')),
          h(2, $gettext('Done this week')),
          ul(''),
          h(2, $gettext('Next week')),
          ul(''),
          h(2, $gettext('Risks')),
          table([$gettext('Risk'), $gettext('Impact'), $gettext('Action')], ['', '', ''])
        )
    }
  ]
}
