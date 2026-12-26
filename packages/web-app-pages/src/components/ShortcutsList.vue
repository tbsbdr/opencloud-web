<template>
  <table class="ext:w-full ext:border-collapse ext:text-sm">
    <caption class="ext:sr-only" v-text="$gettext('Keyboard shortcuts')" />
    <tbody>
      <tr v-for="row in rows" :key="row[1]" class="ext:border-b ext:last:border-b-0">
        <td class="ext:py-1.5 ext:pe-4 ext:whitespace-nowrap">
          <kbd
            v-for="k in row[0]"
            :key="k"
            class="ext:me-1 ext:rounded ext:bg-role-surface-container ext:px-1.5 ext:py-0.5 ext:font-mono"
            >{{ k }}</kbd
          >
        </td>
        <td class="ext:py-1.5" v-text="row[1]" />
      </tr>
    </tbody>
  </table>
</template>

<script setup lang="ts">
import { useGettext } from 'vue3-gettext'
import type { Modal } from '@opencloud-eu/web-pkg'

defineProps<{ modal: Modal }>()

const { $gettext } = useGettext()
const mod = navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl'
const rows: [string[], string][] = [
  [['/'], $gettext('Insert a block')],
  [['@'], $gettext('Mention a person')],
  [['[['], $gettext('Link a page or file')],
  [['#', '##', '###'], $gettext('Headings')],
  [['-', '1.'], $gettext('Lists')],
  [['[ ]'], $gettext('Checklist')],
  [['>'], $gettext('Quote')],
  [['```'], $gettext('Code block')],
  [['---'], $gettext('Divider')],
  [[`${mod}B`, `${mod}I`, `${mod}U`], $gettext('Bold, italic, underline')],
  [[`${mod}⇧H`], $gettext('Highlight')],
  [['⌥⇧↑', '⌥⇧↓'], $gettext('Move block')],
  [[`${mod}D`], $gettext('Duplicate block')],
  [[`${mod}Z`, `${mod}⇧Z`], $gettext('Undo, redo')],
  [[`${mod}F`], $gettext('Search and replace')],
  [[`${mod}/`], $gettext('This overview')]
]
</script>
