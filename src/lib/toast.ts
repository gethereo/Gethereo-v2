export type ToastTone = 'success' | 'error' | 'info'
export interface ToastItem {
  id: number
  title: string
  tone: ToastTone
}
export const MAX_TOASTS = 2
export const TOAST_MS = 5000

export type ToastAction = { type: 'add'; toast: ToastItem } | { type: 'dismiss'; id: number }

/** Newest first, at most two visible. */
export function toastReducer(state: ToastItem[], action: ToastAction): ToastItem[] {
  if (action.type === 'add') return [action.toast, ...state].slice(0, MAX_TOASTS)
  return state.filter((t) => t.id !== action.id)
}

/** Errors wait for the user; everything else goes away by itself. */
export function autoDismisses(tone: ToastTone): boolean {
  return tone !== 'error'
}
