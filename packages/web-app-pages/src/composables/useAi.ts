import { computed, unref } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import type { Resource } from '@opencloud-eu/web-client'
import { useUserStore } from '@opencloud-eu/web-pkg'

/** An OpenAI-compatible chat service of the user's choice: Ollama, a company model, OpenAI … */
export interface AiSettings {
  /** up to and including the API version, e.g. http://localhost:11434/v1 */
  url: string
  model: string
  /** services like Ollama need none */
  key: string
  /** whether new pages get a name and a place on their own */
  autoOrganize: boolean
}

/** What the service answered instead of a text, e.g. that it doesn't know the model or the key. */
export class AiServiceError extends Error {}

// local models take their time
const timeout = 3 * 60 * 1000

async function getReason(response: Response) {
  const body = await response.json().catch((): null => null)
  // most services wrap it, some don't
  const reason = body?.error?.message ?? body?.error ?? body?.message
  const text = typeof reason === 'string' ? reason : response.statusText
  return [response.status, text.slice(0, 200)].filter(Boolean).join(': ')
}

/**
 * The user's own AI service. Requests go straight from the browser to it. The settings, key
 * included, stay in the storage of this browser, by account: others may use it as well.
 */
export function useAi() {
  const userStore = useUserStore()
  const settings = useLocalStorage<AiSettings>(
    () => `oc_pagesAi_${userStore.user?.id ?? ''}`,
    { url: '', model: '', key: '', autoOrganize: false },
    { mergeDefaults: true, writeDefaults: false }
  )
  const isConfigured = computed(() => !!unref(settings).url && !!unref(settings).model)

  /** What is in a vault is encrypted for a reason. Without an account there are no settings. */
  function canRead(resource: Pick<Resource, 'isInVault'>) {
    return !!userStore.user?.id && !resource.isInVault
  }

  /** Resolves to the answer. Throws if there is none. */
  async function chat(system: string, user: string): Promise<string> {
    const { url, model, key } = unref(settings)
    const response = await fetch(`${url.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(key && { Authorization: `Bearer ${key}` })
      },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ]
      }),
      signal: AbortSignal.timeout(timeout)
    })
    if (!response.ok) {
      throw new AiServiceError(await getReason(response))
    }
    const answer = (await response.json())?.choices?.[0]?.message?.content
    if (typeof answer !== 'string' || !answer.trim()) {
      throw new Error('The AI service sent no answer')
    }
    return answer.trim()
  }

  return { settings, isConfigured, canRead, chat }
}
