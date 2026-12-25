<template>
  <oc-button
    :id="id"
    :appearance="variant === 'primary' ? 'filled' : 'raw'"
    :color-role="variant === 'primary' ? 'secondaryContainer' : undefined"
    :aria-label="ariaLabel"
    size="small"
  >
    <slot name="trigger" />
  </oc-button>
  <oc-drop
    :toggle="`#${id}`"
    :drop-id="`${id}-drop`"
    mode="click"
    position="bottom-end"
    padding-size="small"
    close-on-click
    class="w-auto min-w-3xs"
  >
    <oc-list>
      <li v-for="item in items" :key="item.label">
        <p
          v-if="item.section"
          class="m-0 px-2 pt-2 pb-1 text-xs font-semibold text-role-on-surface-variant"
          v-text="item.section"
        />
        <oc-button appearance="raw" justify-content="left" class="w-full" @click="item.run()">
          <oc-icon :name="item.icon" :fill-type="item.fill || 'line'" />
          <span v-text="item.label" />
        </oc-button>
      </li>
    </oc-list>
  </oc-drop>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import type { MenuItem } from '../types'

withDefaults(
  defineProps<{ items: MenuItem[]; ariaLabel?: string; variant?: 'primary' | 'icon' }>(),
  { ariaLabel: undefined, variant: 'icon' }
)
const id = `pages-menu-${useId()}`
</script>
