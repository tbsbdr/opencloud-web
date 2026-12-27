import type { Component } from 'vue'
import { VueRenderer } from '@tiptap/vue-3'
import type { SuggestionKeyDownProps, SuggestionProps } from '@tiptap/suggestion'

export interface SuggestionMenuHandle {
  onUpdate: () => void
  onKeyDown: (event: KeyboardEvent) => boolean
}

/** Shows a component as menu of a suggestion, see also `useSuggestionMenu`. */
export function renderSuggestionMenu<T>(menu: Component, menuProps: Record<string, unknown> = {}) {
  return () => {
    let renderer: VueRenderer | null = null

    function getHandle(): SuggestionMenuHandle | null {
      return (renderer?.ref as SuggestionMenuHandle | undefined) ?? null
    }

    return {
      onStart: (props: SuggestionProps<T>) => {
        renderer = new VueRenderer(menu, {
          props: { ...props, ...menuProps },
          editor: props.editor
        })
        if (renderer.el) {
          document.body.appendChild(renderer.el)
        }
      },
      onUpdate: (props: SuggestionProps<T>) => {
        renderer?.updateProps({ ...props, ...menuProps })
        getHandle()?.onUpdate()
      },
      onKeyDown: ({ event }: SuggestionKeyDownProps) => {
        return getHandle()?.onKeyDown(event) ?? false
      },
      onExit: () => {
        renderer?.el?.remove()
        renderer?.destroy()
        renderer = null
      }
    }
  }
}
