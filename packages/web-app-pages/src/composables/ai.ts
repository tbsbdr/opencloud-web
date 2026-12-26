import { computed, ref, unref } from 'vue'

/** An OpenAI-compatible chat service of the user's choice: Ollama, a company model, OpenAI … */
export interface AiSettings {
  /** base URL up to and including the API version, e.g. http://localhost:11434/v1 */
  url: string
  model: string
  /** optional; services like Ollama need none */
  key: string
}

export type AiTask = 'summarize' | 'rewrite' | 'translate' | 'continue'

const INSTRUCTIONS: Record<AiTask, string> = {
  summarize: 'Summarize the text in a few sentences, in the language of the text.',
  rewrite:
    'Rewrite the text to be clear and concise. Keep its language, meaning and Markdown structure.',
  translate: 'Translate the text into %{language}. Keep its Markdown structure.',
  continue:
    'Continue the text with one or two paragraphs in the same language and style. Answer only with the continuation.'
}

/** The chat completion request for a task; the text goes as the user message. */
export function aiRequest(settings: AiSettings, task: AiTask, text: string, language = 'English') {
  return {
    url: `${settings.url.replace(/\/+$/, '')}/chat/completions`,
    init: {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(settings.key && { Authorization: `Bearer ${settings.key}` })
      },
      body: JSON.stringify({
        model: settings.model,
        stream: false,
        messages: [
          {
            role: 'system',
            content: `${INSTRUCTIONS[task].replace('%{language}', language)} Answer in Markdown without any preamble.`
          },
          { role: 'user', content: text }
        ]
      })
    }
  }
}

const STORAGE_KEY = 'pages.ai'
function load(): AiSettings {
  try {
    return { url: '', model: '', key: '', ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') }
  } catch {
    return { url: '', model: '', key: '' }
  }
}
// one copy for the whole app, so every menu sees a change at once
const settings = ref<AiSettings>(load())

/**
 * The user's own AI service. Requests go straight from the browser to that service; OpenCloud
 * neither sees nor stores them. The settings, key included, stay in this browser's storage.
 */
export function useAi() {
  const configured = computed(() => !!unref(settings).url && !!unref(settings).model)

  function save(next: AiSettings) {
    settings.value = { ...next, url: next.url.trim(), model: next.model.trim() }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(unref(settings)))
  }

  async function run(task: AiTask, text: string, language?: string): Promise<string> {
    const { url, init } = aiRequest(unref(settings), task, text, language)
    const res = await fetch(url, init)
    if (!res.ok) {
      throw new Error(`${res.status} ${res.statusText}`)
    }
    const answer = (await res.json())?.choices?.[0]?.message?.content
    if (typeof answer !== 'string' || !answer.trim()) {
      throw new Error('The AI service sent no answer')
    }
    return answer.trim()
  }

  return { settings, configured, save, run }
}
