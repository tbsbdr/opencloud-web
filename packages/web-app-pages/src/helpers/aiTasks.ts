export type AiTask = 'summarize' | 'rewrite' | 'translate' | 'continue'

const markdownAnswer = 'Answer in Markdown without any preamble.'

/** What the service has to do with the text the user sends. `language` is in English. */
export function getInstructions(task: AiTask, language = 'English') {
  switch (task) {
    case 'summarize':
      return `Summarize the text in a few sentences, in the language of the text. ${markdownAnswer}`
    case 'rewrite':
      return `Rewrite the text to be clear and concise. Keep its language, meaning and Markdown structure. ${markdownAnswer}`
    case 'translate':
      // small models return the text as it is if the language isn't named again at the end
      return `Translate the text into ${language}. Keep its Markdown formatting. Answer only with the ${language} translation, without a preamble or code block.`
    case 'continue':
      return `Continue the text with one or two paragraphs in the same language and style. Answer only with the continuation. ${markdownAnswer}`
  }
}
