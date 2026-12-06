import { useRouter } from '@tanstack/react-router'
import { Fragment, useEffect, useRef, useState } from 'react'
import { ArrowDown } from 'lucide-react'
import { setLiveBuild } from '~/lib/live-build'
import { sectorOf } from '~/lib/project'
import { Burst } from '~/components/app/Burst'
import { CopyButton } from '~/components/app/CopyButton'
import { Orb } from '~/components/app/Orb'
import { Typed } from '~/components/app/Typed'
import { ProcessMonitor } from '~/components/app/ProcessMonitor'
import { PromptDock } from '~/components/app/PromptDock'
import { MAX_IMAGES, readAttachment, type Attachment } from '~/lib/attachments'
import { Badge, toneForStatus } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { useToast } from '~/components/ui/toast'
import { Textarea } from '~/components/ui/input'
import type { MessageKey } from '~/i18n'
import { useLocale, useT } from '~/i18n/context'
import { deriveFixes, deriveSteps, isFinalStatus, lastBlueprint, lastDetail, receiptText } from '~/lib/build-view'
import { formatDate } from '~/lib/format'
import { advanceProjectBuild, getBuildLive, startBuild, stopBuild, type BuildView, type EventView } from '~/server/builds'
import { dismissAction, sendMessage, startConversation, type MessageView } from '~/server/chat'

type Props = {
  /** Arrived from the start screen with the build button already pressed: begin the build without asking anything. */
  autostart?: boolean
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

export function BuildPanel({ projectId, initial, onOpenPreview, autostart = false }: Props) {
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
  const stick = useRef(true) // the person is at the bottom of the thread: new things scroll into view
  const [showJump, setShowJump] = useState(false)
  const [stoppedId, setStoppedId] = useState<string | null>(null)
  const turn = useRef(0)
  const [freshId, setFreshId] = useState<string | null>(null)
  const [burst, setBurst] = useState(false)
  const prevStatus = useRef(initial.builds[0]?.status)
  const pending = useRef<{ id: string; override: string | undefined; value: string; files: Attachment[] } | null>(null)
  const notify = useToast()

  const active = build ? !isFinalStatus(build.status) && stoppedId !== build.id : false
  // while the first build runs, the preview panel sketches the site in the architect's colours
  const planned = lastBlueprint(events)
  const planKey = planned ? `${planned.name}|${planned.palette.join(',')}|${planned.mood ?? ''}` : ''
  useEffect(() => {
    if (active && !initial.hasVersion && planned) setLiveBuild({ name: planned.name, mood: planned.mood, palette: planned.palette, sector: sectorOf(`${build?.prompt ?? ''} ${planned.name}`) })
    else setLiveBuild(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, planKey, initial.hasVersion])
  useEffect(() => () => setLiveBuild(null), [])
  // a build that finishes while you watch ends with a small celebration
  useEffect(() => {
    const now = build?.status
    if (prevStatus.current && !isFinalStatus(prevStatus.current) && now === 'succeeded') setBurst(true)
    prevStatus.current = now
  }, [build?.status])
  const eventCount = events.length
  const buildId = build?.id
  const status = build?.status

  // While a build runs, push it forward and refresh the timeline. Safe to close the page: the watchdog continues it.
  useEffect(() => {
    if (!buildId || !active) return
    let cancelled = false
    let busy = false
    let advancing = false
    // The step that pushes the build forward can take over a minute (the model is writing). It runs on its own, so the
    // screen keeps refreshing from the live record every few seconds and shows the real stage the whole time.
    const push = () => {
      if (advancing || cancelled) return
      advancing = true
      void advanceProjectBuild({ data: { id: buildId } }).catch(() => undefined).finally(() => {
        advancing = false
      })
    }
    const tick = async () => {
      if (busy || cancelled) return
      busy = true
      try {
        push()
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
  // ... unless the person scrolled up to read: then they are never pulled down, and a chip offers the way back.
  useEffect(() => {
    const el = threadRef.current
    if (!el) return
    if (stick.current) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    else setShowJump(true)
  }, [build?.id, build?.status, eventCount, msgs.length, sending])

  useEffect(() => {
    if (!freshId) return
    const id = window.setInterval(() => {
      const el = threadRef.current
      if (el && stick.current) el.scrollTo({ top: el.scrollHeight })
    }, 120)
    const stop = window.setTimeout(() => window.clearInterval(id), 6000)
    return () => {
      window.clearInterval(id)
      window.clearTimeout(stop)
    }
  }, [freshId])

  function onThreadScroll() {
    const el = threadRef.current
    if (!el) return
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    stick.current = atBottom
    if (atBottom) setShowJump(false)
  }
  function jumpToBottom() {
    const el = threadRef.current
    stick.current = true
    setShowJump(false)
    el?.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }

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
        if (messageId) setMsgs((m) => m.map((x) => (x.id === messageId && x.action?.type === 'build' ? { ...x, action: { ...x.action, state: 'started' as const, buildId: res.buildId } } : x)))
      }
    } catch {
      setMessage(t('build.start.error.unknown'))
    } finally {
      setStarting(false)
    }
  }

  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [attachError, setAttachError] = useState<string | null>(null)
  async function onAttach(files: File[]) {
    setAttachError(null)
    for (const file of files) {
      const res = await readAttachment(file)
      if (!res.ok) {
        setAttachError(t(`attach.error.${res.code}` as MessageKey))
        continue
      }
      const a = res.attachment
      let refused = false
      setAttachments((cur) => {
        const images = cur.filter((x) => x.kind === 'image').length
        const docs = cur.filter((x) => x.kind === 'doc').length
        if ((a.kind === 'image' && images >= MAX_IMAGES) || (a.kind === 'doc' && docs >= 1)) {
          refused = true
          return cur
        }
        return [...cur, a]
      })
      if (refused) setAttachError(t('attach.error.limit'))
    }
  }

  async function onSend(override?: string) {
    const value = (override ?? text).trim() || (override === undefined && attachments.length > 0 ? t('attach.default') : '')
    if (!value || sending) return
    stick.current = true
    const myTurn = ++turn.current
    // the message appears at once and the field is empty and ready again: nothing waits for the answer
    const temp: MessageView = { id: `tmp-${Date.now()}`, role: 'user', content: value, createdAt: new Date().toISOString(), action: null }
    const sentAttachments = attachments
    pending.current = { id: temp.id, override, value, files: sentAttachments }
    setMsgs((m) => [...m, temp])
    if (override === undefined) {
      setText('')
      setAttachments([])
    }
    setSending(true)
    setChatError(null)
    try {
      const images = override === undefined ? sentAttachments.filter((a) => a.kind === 'image').map((a) => (a.kind === 'image' ? a.dataUrl : '')) : []
      const doc = override === undefined ? sentAttachments.find((a) => a.kind === 'doc') : undefined
      const res = await sendMessage({ data: { projectId, text: value, ...(images.length ? { images } : {}), ...(doc && doc.kind === 'doc' ? { document: { name: doc.name, text: doc.text } } : {}) } })
      if (turn.current !== myTurn) return // cancelled meanwhile: the screen is already idle, the late answer is ignored
      if (res.ok) {
        setMsgs((m) => [...m.filter((x) => x.id !== temp.id), ...res.messages])
        const reply = res.messages.find((x) => x.role === 'assistant')
        if (reply) setFreshId(reply.id)
      } else {
        const base = t(`chat.error.${res.code}` as MessageKey)
        setChatError(res.code === 'rate_limited' && res.retryAfterSeconds ? `${base} ${res.retryAfterSeconds} ${t('build.seconds')}` : base)
        giveBack(temp.id, override, value, sentAttachments)
      }
    } catch {
      if (turn.current !== myTurn) return
      setChatError(t('chat.error.ai_failed'))
      giveBack(temp.id, override, value, sentAttachments)
    } finally {
      if (turn.current === myTurn) {
        setSending(false)
        pending.current = null
      }
    }
  }

  /** "Stop" while the assistant is thinking: the screen is idle again at once and the words go back into the field. */
  function onCancelSend() {
    const p = pending.current
    if (!p) return
    turn.current += 1
    pending.current = null
    setSending(false)
    giveBack(p.id, p.override, p.value, p.files)
  }

  /** The message did not go through: take it off the screen and put the words (and files) back in the field. */
  function giveBack(tempId: string, override: string | undefined, value: string, files: Attachment[]) {
    setMsgs((m) => m.filter((x) => x.id !== tempId))
    if (override === undefined) {
      setText((cur) => (cur.trim() ? cur : value))
      setAttachments((cur) => (cur.length ? cur : files))
    }
  }

  // Zero-friction start: the person pressed the build button on the start screen (the cost was on the button).
  const autostarted = useRef(false)
  useEffect(() => {
    if (!autostart || autostarted.current) return
    autostarted.current = true
    // never twice: not after a reload (a build or messages exist), not without credits or a ready system
    const eligible = initial.dbReady && initial.canBuild && initial.builds.length === 0 && msgs.length === 0 && initial.balance >= initial.costs.create
    void router.navigate({ to: '.', search: {}, replace: true })
    if (eligible) void onStart()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The assistant welcomes a new project by itself: it restates the idea and asks what to prioritise. Once per project.
  const opened = useRef(false)
  // the first message, shown as the person's bubble right away while the assistant's welcome is written
  const [openingText, setOpeningText] = useState<string | null>(null)
  useEffect(() => {
    if (opened.current || autostart || !initial.chatReady || !initial.dbReady || initial.hasVersion || msgs.length > 0 || initial.builds.length > 0) return
    opened.current = true
    setOpeningText(initial.idea)
    setSending(true)
    startConversation({ data: { projectId } })
      .then((res) => {
        if (res.ok) setMsgs((m) => (m.length === 0 ? res.messages : m))
        else if (res.code !== 'conversation_full') setChatError(t(`chat.error.${res.code}` as MessageKey))
      })
      .catch(() => setChatError(t('chat.error.ai_failed')))
      .finally(() => {
        setSending(false)
        setOpeningText(null)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function onDismiss(id: string) {
    try {
      const res = await dismissAction({ data: { messageId: id } })
      if (res.ok) setMsgs((m) => m.map((x) => (x.id === id && x.action?.type === 'build' ? { ...x, action: { ...x.action, state: 'dismissed' as const } } : x)))
    } catch {
      /* the card stays as it is */
    }
  }

  async function onStop() {
    if (!buildId) return
    setStopping(true)
    try {
      const res = await stopBuild({ data: { id: buildId } })
      if (!res.ok) return
      // The screen goes idle at once and stops polling. The server finishes the stop (and the refund) on its own:
      // one push now, one check a little later.
      setStoppedId(buildId)
      setBuild((b) => (b && !isFinalStatus(b.status) ? { ...b, status: 'stopped' } : b))
      const sync = async (push: boolean) => {
        try {
          if (push) await advanceProjectBuild({ data: { id: buildId } })
          const live = await getBuildLive({ data: { id: buildId } })
          if (live) {
            setBuild(isFinalStatus(live.build.status) ? live.build : { ...live.build, status: 'stopped' })
            setEvents(live.events)
            setBalance(live.balance)
          }
          void router.invalidate()
        } catch {
          /* the watchdog finishes it anyway */
        }
      }
      void sync(true)
      window.setTimeout(() => void sync(false), 15_000)
    } catch {
      /* nothing stopped: the build card stays as it is */
    } finally {
      setStopping(false)
    }
  }

  const steps = build ? deriveSteps(build, events) : []
  const fixes = build ? deriveFixes(events) : []
  const isChange = initial.aiReady && initial.hasVersion
  const cost = isChange ? initial.costs.edit : initial.costs.create
  const notEnough = balance < cost

  const promptOf = (b: BuildView) => (b.mode === 'ai' ? b.prompt || b.kind : t('build.badge.test'))
  const chatMode = initial.chatReady
  const canCompose = initial.dbReady && initial.canBuild && !active
  const actionLabel = t(isChange ? 'build.action.change' : initial.aiReady ? 'build.action.build' : 'build.action.start')
  const buildDisabled = !initial.canBuild || active || starting

  /** The live monitor of the newest build: progress while it runs, the outcome and cost when it is done. */
  const latestInner = build ? (
    <ProcessMonitor
      build={build}
      steps={steps}
      fixes={fixes}
      detail={lastDetail(events)}
      blueprint={lastBlueprint(events)}
      when={formatDate(build.startedAt, locale)}
      stopping={stopping}
      copied={copied}
      onStop={() => void onStop()}
      onOpenPreview={onOpenPreview}
      onCopy={async () => {
        try {
          await navigator.clipboard.writeText(
            receiptText({
              id: build.id, status: build.status, estimated: build.estimatedCredits, reserved: build.reservedCredits,
              charged: build.chargedCredits, refunded: build.refundedCredits, sandboxSeconds: build.finishedAt ? Math.max(0, Math.round((Date.parse(build.finishedAt) - Date.parse(build.startedAt)) / 1000)) : 0, steps,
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
    />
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
    if (a.type === 'choices') {
      const last = msgs[msgs.length - 1]
      if (last?.id !== m.id) return null
      return (
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t('chat.options')} data-testid="choices">
          {a.options.map((o) => (
            <button
              key={o}
              type="button"
              disabled={sending}
              onClick={() => void onSend(o)}
              className="min-h-10 rounded-full border border-primary/40 bg-accent-subtle px-3.5 text-left text-sm transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              {o}
            </button>
          ))}
        </div>
      )
    }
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
              <Assistant copyText={m.content}>
                <p className="whitespace-pre-wrap break-words text-sm"><Typed text={m.content} animate={m.id === freshId} /></p>
                {actionCard(m)}
              </Assistant>
            ),
        })),
        ...allBuilds.map((b) => ({ key: `b-${b.id}`, at: b.startedAt, node: <Assistant>{b.id === build?.id ? latestInner : olderSummary(b)}</Assistant> })),
      ].sort((x, y) => x.at.localeCompare(y.at))
    : []
  const emptyChat = chatMode && entries.length === 0 && !sending

  const older = initial.builds.filter((b) => b.id !== build?.id).sort((a, c) => a.startedAt.localeCompare(c.startedAt)).slice(-7)

  return (
    <section className="flex h-full min-h-0 w-full max-w-full flex-col overflow-x-hidden" aria-label={t(chatMode ? 'chat.title' : isChange ? 'build.title.change' : initial.aiReady ? 'build.title.ai' : 'build.title')}>
      {burst && <Burst onDone={() => setBurst(false)} />}
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-3">
        <h2 className="text-lg font-semibold">{t(chatMode ? 'chat.title' : isChange ? 'build.title.change' : initial.aiReady ? 'build.title.ai' : 'build.title')}</h2>
        <Badge tone="accent">{t(chatMode ? 'chat.badge' : initial.aiReady ? 'build.badge.ai' : 'build.badge.test')}</Badge>
      </div>

      <div ref={threadRef} onScroll={onThreadScroll}
        className="mt-3 flex min-h-0 w-full max-w-full flex-1 flex-col gap-4 overflow-y-auto overflow-x-hidden px-4 pb-4">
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
        {chatMode && openingText && <UserBubble>{openingText}</UserBubble>}
        {chatMode && sending && (
          <Assistant thinking>
            <p className="shimmer text-sm font-medium" aria-live="polite">{t('chat.thinking')}</p>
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
        {showJump && (
          <button
            type="button"
            onClick={jumpToBottom}
            className="sticky bottom-2 z-10 mx-auto inline-flex min-h-8 items-center gap-1.5 rounded-full border border-white/10 bg-card/90 px-3 text-xs text-foreground shadow-lg backdrop-blur hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowDown aria-hidden className="size-3.5" />
            {t('chat.jump')}
          </button>
        )}
      </div>

      {chatMode && initial.dbReady && (
        <PromptDock
          value={text}
          onChange={setText}
          onSend={() => void onSend()}
          sending={sending}
          error={chatError}
          chips={[t('dock.chip.1'), t('dock.chip.2'), t('dock.chip.3'), t('dock.chip.4')]}
          attachments={attachments}
          onCancel={onCancelSend}
          onAttach={(files) => void onAttach(files)}
          onRemoveAttachment={(id) => setAttachments((cur) => cur.filter((a) => a.id !== id))}
          attachError={attachError}
        />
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
    <div className="bubble-user ml-auto max-w-[88%] break-words rounded-2xl rounded-br-md px-3.5 py-2 text-sm">
      <span className="line-clamp-4">{children}</span>
    </div>
  )
}

function Assistant({ children, copyText, thinking = false }: { children: React.ReactNode; copyText?: string; thinking?: boolean }) {
  return (
    <div className="glass group relative max-w-full rounded-2xl rounded-bl-md border-l-2 border-l-primary/50 p-3.5">
      {(copyText || thinking) && (
        <div className="mb-2 flex items-center gap-2">
          <Orb active={thinking} />
          <span className="eyebrow !tracking-[0.2em]">Gethereo</span>
        </div>
      )}
      {children}
      {copyText && (
        // on a computer it appears on hover; on a phone it is always there, but quiet
        <div className="mt-1 flex justify-end [@media(hover:hover)]:absolute [@media(hover:hover)]:bottom-1 [@media(hover:hover)]:right-1 [@media(hover:hover)]:mt-0">
          <CopyButton text={copyText} className="opacity-60 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100" />
        </div>
      )}
    </div>
  )
}
