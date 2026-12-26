import { useGettext } from 'vue3-gettext'
import {
  bullets,
  doc,
  heading,
  type NoteContent,
  paragraph,
  quote,
  steps,
  table,
  tasks
} from '../helpers/noteContent'

export interface PageTemplate {
  id: string
  icon: string
  title: string
  description: string
  getContent: () => NoteContent
}

/** What an empty page can start with. */
export function usePageTemplates() {
  const { $gettext } = useGettext()

  const templates: PageTemplate[] = [
    {
      id: 'meeting',
      icon: 'team',
      title: $gettext('Meeting notes'),
      description: $gettext('Agenda, decisions, tasks'),
      getContent: () =>
        doc(
          table([$gettext('Date'), $gettext('Participants')]),
          heading($gettext('Agenda')),
          bullets('', ''),
          heading($gettext('Decisions')),
          bullets(''),
          heading($gettext('Tasks')),
          tasks('')
        )
    },
    {
      id: 'decision',
      icon: 'scales-3',
      title: $gettext('Decision'),
      description: $gettext('Options, pros and cons'),
      getContent: () =>
        doc(
          quote($gettext('What do we need to decide, and by when?')),
          heading($gettext('Options')),
          table([$gettext('Option'), $gettext('Pros'), $gettext('Cons')], ['A', 'B']),
          heading($gettext('Decision')),
          paragraph(),
          heading($gettext('Next steps')),
          tasks('')
        )
    },
    {
      id: 'project',
      icon: 'rocket',
      title: $gettext('Project overview'),
      description: $gettext('Facts, milestones, team'),
      getContent: () =>
        doc(
          paragraph($gettext('One sentence on what this project delivers and why.')),
          heading($gettext('Key facts')),
          bullets($gettext('Goal:'), $gettext('Budget:'), $gettext('Deadline:')),
          heading($gettext('Milestones')),
          table([$gettext('Milestone'), $gettext('Date'), $gettext('Status')], ['', '']),
          heading($gettext('Who to ask')),
          bullets('')
        )
    },
    {
      id: 'how-to',
      icon: 'guide',
      title: $gettext('How-to article'),
      description: $gettext('Steps with pictures'),
      getContent: () =>
        doc(
          paragraph($gettext('What you will achieve and what you need.')),
          heading($gettext('Steps')),
          steps('', '', ''),
          heading($gettext('Troubleshooting')),
          bullets('')
        )
    },
    {
      id: 'policy',
      icon: 'shield-check',
      title: $gettext('Policy'),
      description: $gettext('Validity, owner, review'),
      getContent: () =>
        doc(
          table([$gettext('Valid from'), $gettext('Owner'), $gettext('Next review')]),
          heading($gettext('Purpose')),
          paragraph(),
          heading($gettext('Rules')),
          bullets('', ''),
          heading($gettext('Questions')),
          paragraph()
        )
    },
    {
      id: 'status',
      icon: 'bar-chart-box',
      title: $gettext('Weekly status'),
      description: $gettext('Progress and risks'),
      getContent: () =>
        doc(
          paragraph($gettext('Overall:')),
          heading($gettext('Done this week')),
          bullets(''),
          heading($gettext('Next week')),
          bullets(''),
          heading($gettext('Risks')),
          table([$gettext('Risk'), $gettext('Impact'), $gettext('Action')])
        )
    }
  ]

  return { templates }
}
