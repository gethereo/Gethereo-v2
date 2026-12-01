/**
 * Decides, before anything is created, whether what the person typed is a conversation or a build brief.
 * Deterministic and offline: it only picks the button and the next step; the assistant (server) never trusts it.
 *  - "empty":   nothing meaningful yet (button stays off)
 *  - "chat":    greeting, thanks, a question, or an open idea too short to build from -> talk it through, create nothing
 *  - "build":   a described app or feature -> a project can be created
 */
export type Intent = 'empty' | 'chat' | 'build'

const SMALL_TALK = [
  'selam', 'selamlar', 'merhaba', 'merhabalar', 'slm', 'mrb', 'hey', 'hi', 'hello', 'hola', 'yo', 'sa', 'günaydın', 'iyi akşamlar', 'iyi geceler',
  'good morning', 'good evening', 'teşekkürler', 'teşekkür ederim', 'sağ ol', 'sağol', 'eyvallah', 'thanks', 'thank you', 'thx', 'ok', 'tamam',
  'nasılsın', 'naber', 'nasıl gidiyor', 'how are you', 'whats up', "what's up", 'sup',
]
const QUESTION_PHRASES = [
  'ne yapabilirsin', 'neler yapabilirsin', 'sen kimsin', 'nasıl çalış', 'bana bir fikir ver', 'fikir ver', 'bir fikir', 'öner', 'tavsiye',
  'what can you do', 'who are you', 'how does', 'how do', 'give me an idea', 'idea for', 'suggest',
]
const QUESTION_STARTS = ['ne ', 'neden ', 'nasıl ', 'kim ', 'kaç ', 'hangi ', 'what ', 'why ', 'how ', 'who ', 'which ', 'can you ', 'could you ', 'is it ', 'are you ', 'do you ']

/** Open ideas shorter than this many words are talked through first. */
export const MIN_BUILD_WORDS = 3

const norm = (s: string) => s.toLocaleLowerCase('tr').replace(/[.!…,;:]+/g, ' ').replace(/\s+/g, ' ').trim()

export function wordCount(text: string): number {
  const n = norm(text)
  return n ? n.split(' ').length : 0
}

/** Questions about Gethereo itself (who it is, what it does, how it works, which technology): always a conversation, never a build. */
const PLATFORM_QUESTION = /gethereo\W*(nedir|ne\b|kim|nasıl|hakkında|what|who|how)|kimsiniz|sen kimsin|ne işe yar|neye yar|amaçlarınız|teknolojik güç|hangi (model|teknoloji|yapay)|nasıl çalış(ıyor|ır)\b|who are you|what is gethereo|what do you do|how does (it|this|gethereo) work|which (model|technolog)|what technolog/i
export const isPlatformQuestion = (text: string): boolean => PLATFORM_QUESTION.test(text)

export function classifyIdea(text: string): Intent {
  const raw = text.trim()
  if (raw.length < 2) return 'empty'
  const n = norm(raw)
  if (PLATFORM_QUESTION.test(raw)) return 'chat'
  if (SMALL_TALK.includes(n)) return 'chat'
  if (/^(selam|merhaba|hello|hi|hey)\b/.test(n) && wordCount(n) <= 3) return 'chat'
  if (QUESTION_PHRASES.some((p) => n.includes(p)) && wordCount(n) <= 9) return 'chat'
  if (raw.endsWith('?') || QUESTION_STARTS.some((q) => `${n} `.startsWith(q)) && wordCount(n) <= 12) return 'chat'
  return wordCount(n) >= MIN_BUILD_WORDS ? 'build' : 'chat'
}
