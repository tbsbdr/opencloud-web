import { describe, it, expect } from 'vitest'
import { aiRequest } from '../../../src/composables/ai'

describe('aiRequest', () => {
  it('posts an OpenAI chat completion with the task as system message', () => {
    const { url, init } = aiRequest(
      { url: 'http://localhost:11434/v1/', model: 'llama3.2', key: '' },
      'translate',
      'Hallo',
      'English'
    )
    expect(url).toBe('http://localhost:11434/v1/chat/completions')
    expect(init.headers).not.toHaveProperty('Authorization')
    const body = JSON.parse(init.body)
    expect(body.model).toBe('llama3.2')
    expect(body.messages[0].content).toContain('into English')
    expect(body.messages[1]).toEqual({ role: 'user', content: 'Hallo' })
  })

  it('sends the key as bearer token when set', () => {
    const { init } = aiRequest(
      { url: 'https://ai.example/v1', model: 'm', key: 's3cret' },
      'summarize',
      'x'
    )
    expect(init.headers).toHaveProperty('Authorization', 'Bearer s3cret')
  })
})
