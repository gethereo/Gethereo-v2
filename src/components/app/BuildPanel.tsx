import { useRouter } from '@tanstack/react-router'
import { CheckCircle2, Circle, Loader2, SendHorizontal, XCircle } from 'lucide-react'
import { Fragment, useEffect, useRef, useState } from 'react'
import { Badge, toneForStatus } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { useToast } from '~/components/ui/toast'
import { Textarea } from '~/components/ui/input'
import type { MessageKey } from '~/i18n'
import { useLocale, useT } from '~/i18n/context'
import { deriveFixes, deriveSteps, describeError, isFinalStatus, lastDetail, receiptText, type FixView, type StepView } from '~/lib/build-view'
import { formatDate } from '~/lib/format'
import { advanceProjectBuild, getBuildLive, startBuild, stopBuild, type BuildView, type EventView } from '~/server/builds'
import { dismissAction, sendMessage, type MessageView } from '~/server/chat'

type Props = {
  projectId: string
  initial: {
    builds: BuildView[]
    events: EventView[]
    balance: number
    costs: { create: number; edit: number }
    canBuild: boolean
    aiReady: boolean
    dbReady: boolean
    hasVersion: boolean
    messages: MessageView[]
    chatReady: boolean
    idea: string
  }
  /** Called by the "Open preview" button on a finished build (switches the view on phones). */
  onOpenPreview?: () => void
}

export function BuildPanel({ projectId, initial, onOpenPreview }: Props) {
  const t = useT()
  const locale = useLocale()
  const router = useRouter()
  const [build, setBuild] = useState<BuildView | undefined>(initial.builds[0])
  const [events, setEvents] = useState<EventView[]>(initial.events)
  const [balance, setBalance] = useState(initial.balance)
  const [starting, setStarting] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [request, setRequest] = useState('')
  const [msgs, setMsgs] = useState<MessageView[]>(initial.messages)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [chatError, setChatError] = useState<string | null>(null)
  const threadRef = useRef<HTMLDivElement>(null)
  const notify = useToast()

  const active = build ? !isFinalStatus(build.status) : false
  const eventCount = events.length
  const buildId = build?.id
  const status = build?.status

  // While a build runs, push it forward and refresh the timeline. Safe to close the page: the watchdog continues it.
  useEffect(() => {
    if (!buildId || !active) return
    let cancelled = false
    let busy = false
    const tick = async () => {
      if (busy || cancelled) return
      busy = true
      try {
        await advanceProjectBuild({ data: { id: buildId } })
        const live = await getBuildLive({ data: { id: buildId } })
        if (live && !cancelled) {
          setBuild(live.build)
          setEvents(live.events)
          setBalance(live.balance)
          if (isFinalStatus(live.build.status)) {
            setStopping(false)
            void router.invalidate()
          }
        }
      } catch {
        /* the next tick retries */
      } finally {
        busy = false
      }
    }
    void tick()
    const h = setInterval(() => void tick(), 2500)
    return () => {
      cancelled = true
      clearInterval(h)
    }
  }, [buildId, active, status, router])

  // Keep the newest message in view, like a conversation.
  useEffect(() => {
    const el = threadRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [build?.id, build?.status, eventCount, msgs.length, sending])

  async function onStart(change?: string, messageId?: string) {
    setStarting(true)
    setMessage(null)
    try {
      const res = await startBuild({ data: { projectId, ...(change ? { request: change } : {}), ...(messageId ? { messageId } : {}) } })
      if (!res.ok) {
        const base = t(`build.start.error.${res.code}` as MessageKey)
        setMessage(res.code === 'rate_limited' && res.retryAfterSeconds ? `${base} ${res.retryAfterSeconds} ${t('build.seconds')}` : base)
        return
      }
      const live = await getBuildLive({ data: { id: res.buildId } })
      if (live) {
        setBuild(live.build)
        setEvents(live.events)
        setBalance(live.balance)
        setRequest('')
        if (messageId) setMsgs((m) => m.map((x) => (x.id === messageId && x.action ? { ...x, action: { ...x.action, state: 'started', buildId: res.buildId } } : x)))
      }
    } catch {
      setMessage(t('build.start.error.unknown'))
    } finally {
      setStarting(false)
    }
  }

  async function onSend() {
    const value = text.trim()
    if (!value || sending) return
    setSending(true)
    setChatError(null)
    try {
      const res = await sendMessage({ data: { projectId, text: value } })
      if (res.ok) {
        setMsgs((m) => [...m, ...res.messages])
        setText('')
      } else {
        const base = t(`chat.error.${res.code}` as MessageKey)
        setChatError(res.code === 'rate_limited' && res.retryAfterSeconds ? `${base} ${res.retryAfterSeconds} ${t('build.seconds')}` : base)
      }
    } catch {
      setChatError(t('chat.error.ai_failed'))
    } finally {
      setSending(false)
    }
  }

  async function onDismiss(id: string) {
    try {
      const res = await dismissAction({ data: { messageId: id } })
      if (res.ok) setMsgs((m) => m.map((x) => (x.id === id && x.action ? { ...x, action: { ...x.action, state: 'dismissed' } } : x)))
    } catch {
      /* the card stays as it is */
    }
  }

  async function onStop() {
    if (!buildId) return
    setStopping(true)
    try {
      await stopBuild({ data: { id: buildId } })
    } catch {
      setStopping(false)
    }
  }

  const steps = build ? deriveSteps(build, events) : []
  const fixes = build ? deriveFixes(events) : []
  const isChange = initial.aiReady && initial.hasVersion
  const cost = isChange ? initial.costs.edit : initial.costs.create
  const notEnough = balance < cost

  const timeline = build ? (
    <ol className="divide-y rounded-md border bg-card">
      {steps.map((s) => (
        <Fragment key={s.id}>
          <StepRow step={s} />
          {fixes.filter((f) => f.step === s.id).map((f) => (
            <FixRow key={`fix-${f.round}`} fix={f} />
          ))}
        </Fragment>
      ))}
    </ol>
  ) : null

  const promptOf = (b: BuildView) => (b.mode === 'ai' ? b.prompt || b.kind : t('build.badge.test'))
  const chatMode = initial.chatReady
  const canCompose = initial.dbReady && initial.canBuild && !active
  const actionLabel = t(isChange ? 'build.action.change' : initial.aiReady ? 'build.action.build' : 'build.action.start')
  const buildDisabled = !initial.canBuild || active || starting

  /** The live view of the newest build: progress while it runs, the receipt when it is done. */
  const latestInner = build ? (
    active ? (
      <div aria-live="polite">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">{t('build.timeline')}</h3>
          <span className="text-xs text-muted-foreground">{t(`build.status.${build.status}` as MessageKey)}</span>
        </div>
        <div className="mt-2">{timeline}</div>
        <Button variant="outline" className="mt-3 w-full" disabled={stopping || build.stopRequested} onClick={() => void onStop()}>
          {stopping || build.stopRequested ? t('build.action.stopping') : t('build.action.stop')}
        </Button>
      </div>
    ) : (
      <div aria-live="polite" className="flex flex-col gap-3">
        <Receipt
          build={build}
          steps={steps}
          fixes={fixes}
          detail={lastDetail(events)}
          onOpenPreview={build.status === 'succeeded' ? onOpenPreview : undefined}
          when={formatDate(build.startedAt, locale)}
          onCopy={async () => {
            try {
              await navigator.clipboard.writeText(
                receiptText({
                  id: build.id, status: build.status, estimated: build.estimatedCredits, reserved: build.reservedCredits,
                  charged: build.chargedCredits, refunded: build.refundedCredits, sandboxSeconds: build.sandboxSeconds, steps,
                  errorCode: build.errorCode, detail: lastDetail(events),
                }),
              )
              setCopied(true)
              notify(t('toast.copied'))
              setTimeout(() => setCopied(false), 2000)
            } catch {
              /* clipboard can be blocked */
            }
          }}
          copied={copied}
        />
        <details className="rounded-md border bg-card">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium">{t('build.steps')}</summary>
          <div className="border-t p-2">{timeline}</div>
        </details>
      </div>
    )
  ) : null

  const olderSummary = (b: BuildView) => (
    <p className="flex flex-wrap items-center gap-x-2 text-sm">
      <Badge tone={toneForStatus(b.status)} dot>
        {t(`build.status.${b.status}` as MessageKey)}
      </Badge>
      <span className="num text-xs text-muted-foreground">
        {b.chargedCredits} {t('build.unit')}
        {b.refundedCredits > 0 ? ` · ↩ ${b.refundedCredits}` : ''}
        {b.fixRound > 0 ? ` · ${t('receipt.repairs')} ${b.fixRound}` : ''}
      </span>
    </p>
  )

  const actionCard = (m: MessageView) => {
    const a = m.action
    if (!a) return null
    const price = a.kind === 'edit' ? initial.costs.edit : initial.costs.create
    return (
      <div className="mt-3 rounded-md border bg-surface-subtle p-3" data-testid="action-card">
        <p className="text-xs font-medium text-muted-foreground">{t(a.kind === 'edit' ? 'chat.action.edit' : 'chat.action.create')}</p>
        <p className="mt-1 break-words text-sm">{a.brief}</p>
        {a.state === 'pending' ? (
          <>
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="num inline-flex items-center gap-1.5 text-sm font-medium">
                <span aria-hidden className="size-2 rounded-full bg-primary" />
                {price} <span className="font-sans text-xs font-normal text-muted-foreground">{t('build.unit')}</span>
              </span>
              <span className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => void onDismiss(m.id)}>
                  {t('chat.action.dismiss')}
                </Button>
                <Button size="sm" disabled={buildDisabled || balance < price} aria-busy={starting} onClick={() => void onStart(undefined, m.id)}>
                  {starting ? t('build.action.starting') : t('chat.action.confirm')}
                </Button>
              </span>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">{t('build.cost.refund')}</p>
            {active && <p className="mt-1 text-xs text-muted-foreground">{t('chat.action.busy')}</p>}
            {!initial.canBuild && <p className="mt-1 text-xs text-muted-foreground">{t('build.soon.body')}</p>}
            {balance < price && <p role="alert" className="mt-2 rounded-md bg-warning-subtle p-2 text-xs text-warning">{t('build.lowcredits')}</p>}
            {message && <p role="alert" className="mt-2 rounded-md bg-danger-subtle p-2 text-xs text-danger">{message}</p>}
          </>
        ) : (
          <div className="mt-2">
            <Badge tone={a.state === 'started' ? 'accent' : 'neutral'} dot>
              {t(a.state === 'started' ? 'chat.action.started' : 'chat.action.dismissed')}
            </Badge>
          </div>
        )}
      </div>
    )
  }

  // Chat mode: messages and builds in one conversation, oldest first.
  const allBuilds = [...initial.builds.filter((b) => b.id !== build?.id), ...(build ? [build] : [])]
  const entries = chatMode
    ? [
        ...msgs.map((m) => ({
          key: `m-${m.id}`,
          at: m.createdAt,
          node:
            m.role === 'user' ? (
              <UserBubble>{m.content}</UserBubble>
            ) : (
              <Assistant>
                <p className="whitespace-pre-wrap break-words text-sm">{m.content}</p>
                {actionCard(m)}
              </Assistant>
            ),
        })),
        ...allBuilds.map((b) => ({ key: `b-${b.id}`, at: b.startedAt, node: <Assistant>{b.id === build?.id ? latestInner : olderSummary(b)}</Assistant> })),
      ].sort((x, y) => x.at.localeCompare(y.at))
    : []
  const emptyChat = chatMode && entries.length === 0

  const older = initial.builds.filter((b) => b.id !== build?.id).sort((a, c) => a.startedAt.localeCompare(c.startedAt)).slice(-7)

  return (
    <section className="flex h-full min-h-0 flex-col" aria-label={t(chatMode ? 'chat.title' : isChange ? 'build.title.change' : initial.aiReady ? 'build.title.ai' : 'build.title')}>
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-3">
        <h2 className="text-lg font-semibold">{t(chatMode ? 'chat.title' : isChange ? 'build.title.change' : initial.aiReady ? 'build.title.ai' : 'build.title')}</h2>
        <Badge tone="accent">{t(chatMode ? 'chat.badge' : initial.aiReady ? 'build.badge.ai' : 'build.badge.test')}</Badge>
      </div>

      <div ref={threadRef} className="mt-3 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
        {!initial.dbReady && (
          <p role="status" className="rounded-md bg-warning-subtle p-3 text-sm text-warning">{t('build.dbpending')}</p>
        )}
        {initial.dbReady && !initial.canBuild && !chatMode && (
          <div role="status" className="rounded-md bg-surface-subtle p-4">
            <p className="font-medium">{t('build.soon.title')}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t('build.soon.body')}</p>
          </div>
        )}

        {emptyChat && (
          <Assistant>
            <p className="text-sm">{t(initial.hasVersion ? 'chat.intro.version' : 'chat.intro.new')}</p>
            {!initial.hasVersion && (
              <>
                <p className="mt-2 line-clamp-4 break-words rounded-md bg-surface-subtle px-3 py-2 text-sm text-muted-foreground">{initial.idea}</p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="num inline-flex items-center gap-1.5 text-sm font-medium">
                    <span aria-hidden className="size-2 rounded-full bg-primary" />
                    {initial.costs.create} <span className="font-sans text-xs font-normal text-muted-foreground">{t('build.unit')}</span>
                  </span>
                  <Button size="sm" disabled={buildDisabled || balance < initial.costs.create} aria-busy={starting} onClick={() => void onStart()}>
                    {starting ? t('build.action.starting') : t('chat.intro.build')}
                  </Button>
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">{t('build.cost.refund')}</p>
                {!initial.canBuild && <p className="mt-1 text-xs text-muted-foreground">{t('build.soon.body')}</p>}
                {message && <p role="alert" className="mt-2 rounded-md bg-danger-subtle p-2 text-xs text-danger">{message}</p>}
              </>
            )}
          </Assistant>
        )}

        {chatMode && entries.map((e) => <Fragment key={e.key}>{e.node}</Fragment>)}
        {chatMode && sending && (
          <Assistant>
            <p className="flex items-center gap-1 text-sm text-muted-foreground" aria-live="polite">
              <span className="sr-only">{t('chat.thinking')}</span>
              <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-current motion-reduce:animate-none" />
              <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-current [animation-delay:150ms] motion-reduce:animate-none" />
              <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-current [animation-delay:300ms] motion-reduce:animate-none" />
            </p>
          </Assistant>
        )}

        {!chatMode && initial.dbReady && initial.canBuild && !build && (
          <Assistant>
            <p className="text-sm text-muted-foreground">{t(isChange ? 'build.subtitle.change' : initial.aiReady ? 'build.subtitle.ai' : 'build.subtitle')}</p>
          </Assistant>
        )}

        {!chatMode && older.map((b) => (
          <div key={b.id} className="flex flex-col gap-2">
            <UserBubble>{promptOf(b)}</UserBubble>
            <Assistant>{olderSummary(b)}</Assistant>
          </div>
        ))}

        {!chatMode && build && (
          <div className="flex flex-col gap-2">
            <UserBubble>{promptOf(build)}</UserBubble>
            <Assistant>{latestInner}</Assistant>
          </div>
        )}
      </div>

      {chatMode && initial.dbReady && (
        <div className="shrink-0 border-t bg-background px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
          {chatError && <p role="alert" className="mb-2 rounded-md bg-danger-subtle p-2 text-sm text-danger">{chatError}</p>}
          <label htmlFor="chat-input" className="sr-only">{t('chat.label')}</label>
          <div className="flex items-end gap-2">
            <Textarea
              id="chat-input"
              rows={2}
              className="min-h-12 flex-1 resize-none"
              value={text}
              maxLength={2000}
              placeholder={t('chat.placeholder')}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault()
                  void onSend()
                }
              }}
            />
            <Button size="lg" aria-label={t('chat.send')} disabled={sending || text.trim().length < 1} aria-busy={sending} onClick={() => void onSend()}>
              <SendHorizontal aria-hidden className="size-5" />
            </Button>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">{t('chat.free')}</p>
        </div>
      )}

      {!chatMode && canCompose && (
        <div className="shrink-0 border-t bg-background px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
          {isChange && (
            <>
              <label htmlFor="change-request" className="sr-only">{t('build.composer.label')}</label>
              <Textarea
                id="change-request"
                rows={2}
                className="min-h-16"
                value={request}
                maxLength={2000}
                onChange={(e) => setRequest(e.target.value)}
                placeholder={t('build.composer.placeholder')}
              />
            </>
          )}
          {notEnough && <p role="alert" className="mt-2 rounded-md bg-warning-subtle p-2 text-sm text-warning">{t('build.lowcredits')}</p>}
          {message && <p role="alert" className="mt-2 rounded-md bg-danger-subtle p-2 text-sm text-danger">{message}</p>}
          <div className="mt-2 flex items-center gap-3">
            <div className="min-w-0">
              <p className="sr-only">{t('build.cost.label')}</p>
              <span className="num inline-flex items-center gap-1.5 text-sm font-medium">
                <span aria-hidden className="size-2 rounded-full bg-primary" />
                {cost} <span className="font-sans text-xs font-normal text-muted-foreground">{t('build.unit')}</span>
              </span>
              <p className="num text-[11px] text-muted-foreground">{t('build.cost.after')}: {Math.max(0, balance - cost)}</p>
            </div>
            <Button
              size="lg"
              className="ml-auto"
              disabled={starting || notEnough || (isChange && request.trim().length < 3)}
              aria-busy={starting}
              onClick={() => void onStart(isChange ? request.trim() : undefined)}
            >
              {starting ? t('build.action.starting') : actionLabel}
            </Button>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">{t('build.cost.refund')}</p>
        </div>
      )}
    </section>
  )
}

function UserBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="ml-auto max-w-[88%] break-words rounded-lg rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground">
      <span className="line-clamp-4">{children}</span>
    </div>
  )
}

function Assistant({ children }: { children: React.ReactNode }) {
  return <div className="max-w-full rounded-lg rounded-bl-sm border bg-card p-3">{children}</div>
}

function FixRow({ fix }: { fix: FixView }) {
  const t = useT()
  return (
    <li className="flex items-center justify-between gap-3 bg-warning-subtle px-4 py-3 text-sm">
      <span className="flex items-center gap-2 text-warning">
        <Loader2 aria-hidden className={`size-4 ${fix.state === 'running' ? 'animate-spin motion-reduce:animate-none' : 'hidden'}`} />
        {fix.state === 'applied' && <CheckCircle2 aria-hidden className="size-4" />}
        {t('build.fix.round')} {fix.round}
        {fix.step ? ` · ${t(`build.step.${fix.step}` as MessageKey)}` : ''}
      </span>
      <span className="text-xs text-warning">{t(fix.state === 'running' ? 'build.fix.running' : 'build.fix.applied')}</span>
    </li>
  )
}

function StepRow({ step }: { step: StepView }) {
  const t = useT()
  const label = t(`build.step.${step.id}` as MessageKey)
  const icon =
    step.state === 'passed' ? <CheckCircle2 aria-hidden className="size-4 text-success" /> :
    step.state === 'failed' ? <XCircle aria-hidden className="size-4 text-danger" /> :
    step.state === 'running' ? <Loader2 aria-hidden className="size-4 animate-spin text-primary motion-reduce:animate-none" /> :
    <Circle aria-hidden className="size-4 text-muted-foreground" />
  return (
    <li className="px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-sm">
          {icon}
          {label}
        </span>
        <span className="num text-xs text-muted-foreground">
          {step.durationMs !== undefined ? `${(step.durationMs / 1000).toFixed(1)} ${t('build.seconds')}` : t(`build.step.${step.state}` as MessageKey)}
        </span>
      </div>
      {step.state === 'failed' && step.log && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-muted-foreground">{t('build.log')}</summary>
          <pre className="num mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-sm bg-surface-subtle p-2 text-xs">{step.log}</pre>
        </details>
      )}
    </li>
  )
}

function Receipt({ build, steps, fixes, detail, when, onCopy, copied, onOpenPreview }: { build: BuildView; steps: StepView[]; fixes: FixView[]; detail?: string; when: string; onCopy: () => void; copied: boolean; onOpenPreview?: () => void }) {
  const t = useT()
  const err = describeError(build.errorCode)
  const tone = build.status === 'succeeded' ? 'text-success border-success' : build.status === 'stopped' ? 'text-muted-foreground border-border' : 'text-danger border-danger'
  const lines: [MessageKey, number][] = [
    ['receipt.estimated', build.estimatedCredits], ['receipt.reserved', build.reservedCredits],
    ['receipt.charged', build.chargedCredits], ['receipt.refunded', build.refundedCredits],
  ]
  return (
    <section aria-label={t('receipt.title')} className="num rounded-lg border bg-card p-4 text-sm" style={{ background: 'var(--surface-subtle)' }}>
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium">{t('receipt.title')} · {build.id.slice(0, 8)}</span>
        <span className="text-xs text-muted-foreground">{when}</span>
      </div>
      <dl className="mt-3 border-t border-dashed pt-3">
        {steps.map((s) => (
          <div key={s.id} className="flex justify-between py-0.5">
            <dt>{t(`build.step.${s.id}` as MessageKey)}</dt>
            <dd className={s.state === 'failed' ? 'text-danger' : s.state === 'passed' ? 'text-success' : 'text-muted-foreground'}>
              {t(`build.step.${s.state}` as MessageKey)}{s.durationMs !== undefined ? ` · ${(s.durationMs / 1000).toFixed(1)}${t('build.seconds')}` : ''}
            </dd>
          </div>
        ))}
      </dl>
      <dl className="mt-3 border-t border-dashed pt-3">
        {lines.map(([k, v]) => (
          <div key={k} className={`flex justify-between py-0.5 ${k === 'receipt.refunded' && v > 0 ? 'text-success' : ''}`}>
            <dt>{t(k)}</dt>
            <dd>{k === 'receipt.refunded' && v > 0 ? '↩ ' : ''}{v}</dd>
          </div>
        ))}
        {fixes.length > 0 && (
          <div className="flex justify-between py-0.5 text-warning">
            <dt>{t('receipt.repairs')}</dt>
            <dd>{fixes.length}</dd>
          </div>
        )}
        <div className="flex justify-between py-0.5 text-muted-foreground">
          <dt>{t('receipt.sandbox')}</dt>
          <dd>{build.sandboxSeconds} {t('build.seconds')}</dd>
        </div>
      </dl>
      {build.errorCode && (
        <div className="mt-3 border-t border-dashed pt-3 font-sans text-sm">
          <p role="alert" className="text-danger">
            {t(`build.error.${err.key}` as MessageKey)}{err.step ? `: ${t(`build.step.${err.step}` as MessageKey)}` : ''}.
            {build.chargedCredits === 0 ? ` ${t('build.error.nocharge')}` : ''}
          </p>
          {detail && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-muted-foreground">{t('build.error.detail')}</summary>
              <pre className="num mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-sm bg-card p-2 text-xs">{detail}</pre>
            </details>
          )}
        </div>
      )}
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-dashed pt-3">
        <span className={`rounded-sm border px-2 py-0.5 text-xs font-semibold tracking-wide ${tone}`}>
          {t(`receipt.stamp.${build.status}` as MessageKey)}
        </span>
        <span className="flex items-center gap-1">
          {onOpenPreview && (
            <Button variant="outline" size="sm" className="lg:hidden" onClick={onOpenPreview}>
              {t('build.openPreview')}
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={onCopy}>
            {copied ? t('receipt.copied') : t('receipt.copy')}
          </Button>
        </span>
      </div>
    </section>
  )
}
