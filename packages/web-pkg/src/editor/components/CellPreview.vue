<!-- some cells of an Excel file, as Excel last calculated them -->
<template>
  <div ref="root" class="text-editor-cell-preview" @mousedown.stop>
    <oc-text-input
      v-if="isEditable"
      v-model="input"
      class="mb-3 max-w-60"
      :label="$gettext('Cells')"
      placeholder="Sheet1!A1:D10"
      :error-message="inputError"
      @change="changeRange"
      @keydown.enter.prevent="changeRange"
    />
    <p v-if="hasFailed" v-text="$gettext('These cells could not be loaded')" />
    <oc-spinner v-else-if="!cells" :aria-label="$gettext('Loading preview')" />
    <p v-else-if="!cells.rows.length" v-text="$gettext('These cells are empty')" />
    <div v-else class="overflow-x-auto" tabindex="0" role="group" :aria-label="cells.sheet">
      <table>
        <caption v-text="cells.sheet" />
        <tbody>
          <tr v-for="(row, rowIndex) in cells.rows" :key="rowIndex">
            <td v-for="(text, colIndex) in row" :key="colIndex" v-text="text" />
          </tr>
        </tbody>
      </table>
      <p v-if="cells.isCut" class="mt-1!" v-text="$gettext('Not all of these cells are shown')" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, unref, useTemplateRef, watch } from 'vue'
import { useGettext } from 'vue3-gettext'
import { useIsVisible } from '@opencloud-eu/design-system/composables'
import { useCellPreview } from '../composables/useCellPreview'
import { parseCellRange } from '../helpers/office/cellRange'

const { fileId, range, isEditable } = defineProps<{
  fileId: string
  /** e.g. `Sheet1!A1:D10`, empty for the start of the first sheet */
  range: string
  isEditable: boolean
}>()
const emit = defineEmits<{
  (e: 'update:range', range: string): void
}>()

const { $gettext } = useGettext()
const { cells, hasFailed, load } = useCellPreview()

const input = ref(range)
const inputError = ref('')
function changeRange() {
  const newRange = unref(input).trim()
  const isValid = !!parseCellRange(newRange)
  inputError.value = isValid ? '' : $gettext('Enter a range like A1:D10 or Sheet1!A1:D10')
  if (isValid && newRange !== range) {
    emit('update:range', newRange)
  }
}

function loadCells() {
  load(fileId, parseCellRange(range))
}
// a note can have many files, only those the reader gets to are worth loading
const { isVisible } = useIsVisible({
  target: useTemplateRef<HTMLElement>('root'),
  root: ref<Element>(null),
  onVisibleCallback: loadCells
})
watch(
  () => range,
  (newRange) => {
    // somebody else could have changed it
    input.value = newRange
    if (unref(isVisible)) {
      loadCells()
    }
  }
)
</script>

<style scoped>
.text-editor-cell-preview {
  padding: 12px 16px;
  border-top: 1px solid var(--oc-role-outline-variant);
}
.text-editor-cell-preview p {
  margin: 0;
  color: var(--oc-role-on-surface-variant);
}
.text-editor-cell-preview table {
  margin: 0;
  border-collapse: collapse;
}
.text-editor-cell-preview caption {
  padding-bottom: 4px;
  color: var(--oc-role-on-surface-variant);
  text-align: start;
}
.text-editor-cell-preview td {
  padding: 4px 8px;
  border: 1px solid var(--oc-role-outline-variant);
  white-space: nowrap;
}
</style>
