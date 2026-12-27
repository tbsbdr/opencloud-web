<template>
  <table class="w-full border-collapse text-sm">
    <caption class="sr-only" v-text="$gettext('Keyboard shortcuts')" />
    <tbody>
      <tr v-for="{ keys, title } in shortcuts" :key="title" class="border-b last:border-b-0">
        <td class="py-1.5 pe-4 whitespace-nowrap">
          <kbd
            v-for="key in keys"
            :key="key"
            class="me-1 rounded-sm bg-role-surface-container-high px-1.5 py-0.5 font-mono"
            v-text="key"
          />
        </td>
        <th scope="row" class="py-1.5 text-start font-normal" v-text="title" />
      </tr>
    </tbody>
  </table>
</template>

<script setup lang="ts">
import { useGettext } from 'vue3-gettext'
import { isMacOs, type Modal } from '@opencloud-eu/web-pkg'

defineProps<{ modal: Modal }>()

const { $gettext } = useGettext()

const isMac = isMacOs()
const mod = isMac ? '⌘' : 'Ctrl+'
const shift = isMac ? '⇧' : 'Shift+'
const alt = isMac ? '⌥' : 'Alt+'

const shortcuts = [
  { keys: ['/'], title: $gettext('Insert a block') },
  { keys: ['@'], title: $gettext('Mention a person') },
  { keys: ['[['], title: $gettext('Link a page or file') },
  { keys: ['#', '##', '###'], title: $gettext('Headings') },
  { keys: ['-', '1.'], title: $gettext('Lists') },
  { keys: ['[ ]'], title: $gettext('Checklist') },
  { keys: ['>'], title: $gettext('Quote') },
  { keys: ['```'], title: $gettext('Code block') },
  { keys: ['---'], title: $gettext('Divider') },
  { keys: [`${mod}B`, `${mod}I`, `${mod}U`], title: $gettext('Bold, italic, underline') },
  { keys: [`${alt}F10`], title: $gettext('Go to the toolbar of the selected text') },
  { keys: [`${alt}${shift}↑`, `${alt}${shift}↓`], title: $gettext('Move block') },
  { keys: [`${mod}D`], title: $gettext('Duplicate block') },
  { keys: [`${mod}Z`, `${mod}${shift}Z`], title: $gettext('Undo, redo') },
  { keys: [`${mod}/`], title: $gettext('Show this overview') }
]
</script>
