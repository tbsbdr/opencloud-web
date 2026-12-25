<template>
  <section class="pages-templates" :aria-label="$gettext('Start with a template')">
    <h2 v-text="$gettext('Start with a template')" />
    <div class="pages-templates-grid">
      <button v-for="t in templates" :key="t.id" class="pages-template" @click="$emit('pick', t)">
        <oc-icon :name="t.icon" fill-type="line" />
        <span>
          <strong>{{ t.title() }}</strong>
          <small>{{ t.hint() }}</small>
        </span>
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useGettext } from 'vue3-gettext'
import { pageTemplates, type PageTemplate } from '../composables/templates'

defineEmits<{ (e: 'pick', template: PageTemplate): void }>()
const { $gettext } = useGettext()
const templates = pageTemplates($gettext)
</script>

<style scoped>
.pages-templates {
  border-top: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  margin-top: 32px;
  padding-top: 16px;
}
.pages-templates h2 {
  font-size: 0.875rem;
  margin: 0 0 12px;
  opacity: 0.8;
}
.pages-templates-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}
.pages-template {
  display: flex;
  gap: 12px;
  align-items: center;
  text-align: start;
  border: 1px solid var(--oc-role-outline-variant, #dbe4e8);
  background: var(--oc-role-surface, #fff);
  border-radius: 12px;
  padding: 12px 16px;
  font: inherit;
  color: inherit;
  cursor: pointer;
}
.pages-template:hover,
.pages-template:focus-visible {
  background: var(--oc-role-surface-container-high, #eef1f2);
}
.pages-template span {
  display: flex;
  flex-direction: column;
}
.pages-template small {
  opacity: 0.75;
}
</style>
