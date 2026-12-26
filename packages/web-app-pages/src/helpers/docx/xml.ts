import escape from 'lodash-es/escape'

export function escapeXml(text: string) {
  // without the characters XML can't hold
  return escape(text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ''))
}
