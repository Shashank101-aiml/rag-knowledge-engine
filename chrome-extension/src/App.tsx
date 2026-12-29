import React, { useState, useRef, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { MeshGradient } from '@paper-design/shaders-react'
import {
  BookmarkPlus, Settings, X, CheckCircle2, XCircle,
  Loader2, BookOpen, ChevronRight, Copy, Check, Trash2, Sparkles
} from 'lucide-react'
import { PromptInputBox } from '@/components/ui/ai-prompt-box'

const DEFAULT_API_BASE = 'http://127.0.0.1:8000'

const GLASS = 'rounded-2xl border border-white/[0.08] bg-[#0c0d11]/80 backdrop-blur-xl shadow-2xl'

const STARTER_PROMPTS = [
  'Summarize my recently saved notes',
  'What key concepts connect my latest reads?',
  'Find action items from my saved articles',
]

// ── Types ──────────────────────────────────────────────────────────────────
interface Source { title: string; url?: string; score?: number }
interface Message {
  id: string
  role: 'user' | 'assistant'
  text: string
  sources?: Source[]
  latency?: number
  isError?: boolean
}
type StatusType = 'processing' | 'success' | 'error'
interface StatusState { type: StatusType; message: string }
type HealthState = 'checking' | 'online' | 'offline'

// ── Status Bar ─────────────────────────────────────────────────────────────
const StatusBar: React.FC<{ status: StatusState; onDismiss: () => void }> = ({ status, onDismiss }) => {
  const styles: Record<StatusType, string> = {
    processing: 'text-amber-300/80 bg-amber-500/[0.06]',
    success: 'text-emerald-300/90 bg-emerald-500/[0.06]',
    error: 'text-rose-300/90 bg-rose-500/[0.06]',
  }
  const Icon = status.type === 'processing' ? Loader2 : status.type === 'success' ? CheckCircle2 : XCircle
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.15 }}
      className={`flex items-center gap-2 px-4 py-2 border-b border-white/[0.06] ${styles[status.type]}`}
    >
      <Icon className={`w-3.5 h-3.5 flex-shrink-0 ${status.type === 'processing' ? 'animate-spin' : ''}`} />
      <span className="flex-1 text-[11px] font-normal tracking-wide truncate">{status.message}</span>
      {status.type !== 'processing' && (
        <button onClick={onDismiss} className="opacity-50 hover:opacity-100 transition-opacity" aria-label="Dismiss">
          <X className="w-3 h-3" />
        </button>
      )}
    </motion.div>
  )
}

// ── Message Bubble ─────────────────────────────────────────────────────────
const MessageBubble: React.FC<{ msg: Message }> = ({ msg }) => {
  const isUser = msg.role === 'user'
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    await navigator.clipboard.writeText(msg.text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={`flex gap-2.5 group ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
    >
      {!isUser && (
        <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-amber-400/20 to-orange-500/10 border border-amber-400/30 flex items-center justify-center flex-shrink-0 mt-0.5 text-[11px] font-serif text-amber-300">
          स्
        </div>
      )}
      <div className={`max-w-[85%] flex flex-col gap-1.5 ${isUser ? 'items-end' : 'items-start'}`}>
        <div className={`relative px-3.5 py-2.5 rounded-2xl text-[12px] leading-relaxed whitespace-pre-wrap ${
          isUser
            ? 'bg-gradient-to-br from-amber-400 to-amber-500 text-zinc-950 font-medium rounded-br-sm shadow-md shadow-amber-500/15'
            : msg.isError
            ? 'bg-rose-500/10 border border-rose-500/20 text-rose-200/80 rounded-bl-sm italic'
            : 'bg-white/[0.04] backdrop-blur-xl border border-white/[0.08] text-zinc-200 font-normal rounded-bl-sm'
        }`}>
          {msg.text}
          {!isUser && !msg.isError && msg.id !== 'welcome' && (
            <button
              onClick={handleCopy}
              title="Copy answer"
              className="absolute -top-2 -right-2 opacity-0 group-hover:opacity-100 p-1 rounded-md bg-zinc-900 border border-white/10 text-zinc-400 hover:text-amber-300 transition-all"
            >
              {copied ? <Check className="w-2.5 h-2.5 text-emerald-400" /> : <Copy className="w-2.5 h-2.5" />}
            </button>
          )}
        </div>

        {msg.sources && msg.sources.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {[...new Map(msg.sources.map(s => [s.title, s])).values()].map((src, i) => (
              <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-amber-400/20 bg-amber-500/[0.06] text-amber-200/75 text-[10px] font-normal">
                <BookOpen className="w-2.5 h-2.5 text-amber-400/70" />
                {src.title.length > 26 ? src.title.slice(0, 26) + '…' : src.title}
              </span>
            ))}
            {msg.latency && (
              <span className="text-[10px] text-zinc-500 font-mono px-1">
                {(msg.latency / 1000).toFixed(1)}s
              </span>
            )}
          </div>
        )}
      </div>
    </motion.div>
  )
}

// ── Settings Drawer ────────────────────────────────────────────────────────
const SettingsDrawer: React.FC<{
  folder: string
  apiBase: string
  onFolderChange: (v: string) => void
  onApiBaseChange: (v: string) => void
  onSave: () => void
  onClose: () => void
}> = ({ folder, apiBase, onFolderChange, onApiBaseChange, onSave, onClose }) => (
  <motion.div
    initial={{ opacity: 0, y: -6 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -6 }}
    transition={{ duration: 0.15 }}
    className="border-b border-white/[0.08] bg-[#0a0b0f]/95 backdrop-blur-xl px-4 py-3.5 space-y-3"
  >
    <div className="flex items-center justify-between">
      <span className="text-[10px] font-mono text-amber-400/80 uppercase tracking-[0.15em]">Smriti Settings</span>
      <button onClick={onClose} className="text-zinc-500 hover:text-zinc-200 transition-colors" aria-label="Close settings">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>

    <div>
      <label className="block text-[10px] text-zinc-400 mb-1">Default Vault Folder</label>
      <div className="flex items-center gap-1.5 bg-white/[0.03] border border-white/10 focus-within:border-amber-400/40 rounded-xl px-3 py-2 transition-colors">
        <span className="text-zinc-500 text-[11px] font-mono">vault /</span>
        <input
          value={folder}
          onChange={(e) => onFolderChange(e.target.value)}
          placeholder="articles (blank = auto)"
          className="flex-1 bg-transparent text-zinc-100 text-[11px] outline-none placeholder-zinc-600"
        />
      </div>
    </div>

    <div>
      <label className="block text-[10px] text-zinc-400 mb-1">Backend API URL</label>
      <input
        value={apiBase}
        onChange={(e) => onApiBaseChange(e.target.value)}
        placeholder={DEFAULT_API_BASE}
        className="w-full bg-white/[0.03] border border-white/10 focus:border-amber-400/40 rounded-xl px-3 py-2 text-zinc-100 text-[11px] font-mono outline-none placeholder-zinc-600 transition-colors"
      />
    </div>

    <div className="flex justify-end">
      <button
        onClick={onSave}
        className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[11px] font-semibold transition-colors flex items-center gap-1"
      >
        Save Settings <ChevronRight className="w-3 h-3" />
      </button>
    </div>
  </motion.div>
)

// ── Main App ───────────────────────────────────────────────────────────────
const WELCOME_MESSAGE: Message = {
  id: 'welcome',
  role: 'assistant',
  text: 'Welcome to Smriti (स्मृति). Capture this page or ask anything from your Obsidian knowledge vault.',
}

export default function App() {
  const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE])
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [status, setStatus] = useState<StatusState | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [saveFolder, setSaveFolder] = useState('')
  const [apiBase, setApiBase] = useState(DEFAULT_API_BASE)
  const [health, setHealth] = useState<HealthState>('checking')
  const bottomRef = useRef<HTMLDivElement>(null)
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const checkHealth = useCallback(async (baseUrl: string) => {
    try {
      const res = await fetch(`${baseUrl.replace(/\/$/, '')}/health`)
      setHealth(res.ok ? 'online' : 'offline')
    } catch {
      setHealth('offline')
    }
  }, [])

  useEffect(() => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.get(['defaultFolder', 'apiBase'], (r) => {
        if (r.defaultFolder) setSaveFolder(r.defaultFolder)
        const base = r.apiBase || DEFAULT_API_BASE
        if (r.apiBase) setApiBase(r.apiBase)
        checkHealth(base)
      })
    } else {
      checkHealth(DEFAULT_API_BASE)
    }
  }, [checkHealth])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  const showStatusFor = useCallback((s: StatusState, ms = 4000) => {
    setStatus(s)
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current)
    if (s.type !== 'processing') {
      statusTimerRef.current = setTimeout(() => setStatus(null), ms)
    }
  }, [])

  const addMessage = (role: 'user' | 'assistant', text: string) =>
    setMessages((p) => [...p, { id: `${Date.now()}_${Math.random()}`, role, text }])

  const handleSavePage = useCallback(async () => {
    setIsSaving(true)
    showStatusFor({ type: 'processing', message: 'Capturing page to Smriti…' })
    try {
      const tabs = await new Promise<chrome.tabs.Tab[]>((res) =>
        chrome.tabs.query({ active: true, lastFocusedWindow: true }, res)
      )
      const url = tabs[0]?.url
      if (!url || !url.startsWith('http')) {
        showStatusFor({ type: 'error', message: 'Only http/https pages can be saved.' })
        return
      }
      const folder = saveFolder.trim().replace(/^\/|\/$/g, '') || undefined
      const body: Record<string, unknown> = { url, tags: ['extension-capture', 'smriti'] }
      if (folder) body.folder = folder
      const res = await fetch(`${apiBase.replace(/\/$/, '')}/api/ingest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (data.status === 'success') {
        setHealth('online')
        showStatusFor({ type: 'success', message: `Captured${folder ? ` → vault/${folder}` : ''}. Indexing…` })
        addMessage('assistant', `Page captured into Smriti${folder ? ` (vault/${folder})` : ''}. Indexing runs in the background (~15–30s).`)
      } else {
        showStatusFor({ type: 'error', message: data.detail || 'Backend error' })
      }
    } catch {
      setHealth('offline')
      showStatusFor({ type: 'error', message: 'Cannot reach Smriti backend — is it running?' })
    } finally {
      setIsSaving(false)
    }
  }, [apiBase, saveFolder, showStatusFor])

  const handleSend = useCallback(async (message: string) => {
    if (!message.trim()) return
    setMessages((p) => [...p, { id: Date.now().toString(), role: 'user', text: message }])
    setIsLoading(true)
    showStatusFor({ type: 'processing', message: 'Searching Smriti vault…' })
    try {
      const res = await fetch(`${apiBase.replace(/\/$/, '')}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: message, top_k: 5 }),
      })
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.detail || `HTTP ${res.status}`) }
      const data = await res.json()
      setHealth('online')
      setMessages((p) => [...p, {
        id: Date.now() + '_ai',
        role: 'assistant',
        text: data.answer,
        sources: data.sources,
        latency: data.latency_ms,
      }])
      setStatus(null)
    } catch (e: unknown) {
      const isNetwork = e instanceof Error && e.message.toLowerCase().includes('fetch')
      if (isNetwork) setHealth('offline')
      const msg = isNetwork
        ? 'Cannot reach Smriti backend — check that FastAPI is running on port 8000.'
        : (e instanceof Error ? e.message : 'Unknown error')
      setMessages((p) => [...p, { id: Date.now() + '_err', role: 'assistant', text: msg, isError: true }])
      showStatusFor({ type: 'error', message: msg })
    } finally {
      setIsLoading(false)
    }
  }, [apiBase, showStatusFor])

  const handleSaveSettings = () => {
    const folder = saveFolder.trim().replace(/^\/|\/$/g, '')
    const cleanedApi = apiBase.trim().replace(/\/$/, '') || DEFAULT_API_BASE
    setApiBase(cleanedApi)
    checkHealth(cleanedApi)
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.set({ defaultFolder: folder, apiBase: cleanedApi }, () => {
        showStatusFor({ type: 'success', message: 'Settings saved' }, 2000)
        setShowSettings(false)
      })
    } else {
      setShowSettings(false)
    }
  }

  const handleClearChat = () => {
    setMessages([WELCOME_MESSAGE])
    setStatus(null)
  }

  const showStarterChips = messages.length === 1 && !isLoading

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-[#070709] p-2.5 gap-2.5">

      {/* ── Top Smriti Header ── */}
      <motion.header
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className={`${GLASS} flex items-center justify-between px-3.5 py-2.5 flex-shrink-0`}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center text-zinc-950 font-serif text-sm font-bold shadow-md shadow-amber-500/20">
            स्
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-[12px] font-semibold text-white leading-none tracking-wide">Smriti</h1>
              <span
                title={health === 'online' ? 'Backend connected' : health === 'offline' ? 'Backend offline' : 'Checking backend'}
                className={`w-1.5 h-1.5 rounded-full ${
                  health === 'online' ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' :
                  health === 'offline' ? 'bg-rose-400' : 'bg-amber-400 animate-pulse'
                }`}
              />
            </div>
            <p className="text-[9px] text-zinc-500 leading-none mt-1 font-mono tracking-wider uppercase">Second Brain</p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={handleSavePage}
            disabled={isLoading || isSaving}
            title="Save current page to Smriti"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/25 text-amber-300 text-[11px] font-medium transition-all disabled:opacity-40"
          >
            {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : <BookmarkPlus className="w-3 h-3" />}
            Save
          </button>
          {messages.length > 1 && (
            <button
              onClick={handleClearChat}
              title="Clear conversation"
              className="p-1.5 rounded-xl text-zinc-500 hover:text-zinc-200 hover:bg-white/5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={() => setShowSettings((p) => !p)}
            title="Settings"
            className={`p-1.5 rounded-xl border transition-all ${
              showSettings
                ? 'bg-white/10 border-white/15 text-amber-300'
                : 'border-transparent text-zinc-500 hover:text-zinc-200 hover:bg-white/5'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>
      </motion.header>

      {/* ── Main Chat Container ── */}
      <motion.div
        initial={{ opacity: 0, scale: 0.99 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3, delay: 0.04 }}
        className={`${GLASS} flex-1 relative overflow-hidden flex flex-col min-h-0`}
      >
        <MeshGradient
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.85 }}
          colors={['#070709', '#0e0f14', '#161412', '#1c1710']}
          speed={0.3}
          distortion={0.5}
          swirl={0.06}
        />

        <div className="absolute inset-0 flex flex-col min-h-0">
          <AnimatePresence>
            {showSettings && (
              <SettingsDrawer
                folder={saveFolder}
                apiBase={apiBase}
                onFolderChange={setSaveFolder}
                onApiBaseChange={setApiBase}
                onSave={handleSaveSettings}
                onClose={() => setShowSettings(false)}
              />
            )}
          </AnimatePresence>

          <AnimatePresence>
            {status && <StatusBar status={status} onDismiss={() => setStatus(null)} />}
          </AnimatePresence>

          <main className="flex-1 overflow-y-auto chat-scroll px-3.5 py-4 flex flex-col gap-3.5 min-h-0">
            <AnimatePresence initial={false}>
              {messages.map((msg) => <MessageBubble key={msg.id} msg={msg} />)}
            </AnimatePresence>

            {showStarterChips && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className="flex flex-col gap-1.5 pl-8 pt-1"
              >
                <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  <Sparkles className="w-2.5 h-2.5 text-amber-400/70" /> Try asking
                </span>
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => handleSend(prompt)}
                    className="text-left text-[11px] px-3 py-2 rounded-xl border border-white/[0.07] bg-white/[0.03] hover:bg-amber-500/10 hover:border-amber-400/30 text-zinc-300 hover:text-amber-200 transition-all"
                  >
                    {prompt}
                  </button>
                ))}
              </motion.div>
            )}

            <AnimatePresence>
              {isLoading && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex gap-2.5">
                  <div className="w-6 h-6 rounded-lg bg-amber-500/10 border border-amber-400/30 flex items-center justify-center flex-shrink-0 mt-0.5 text-[11px] font-serif text-amber-300">
                    स्
                  </div>
                  <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-white/[0.04] backdrop-blur-xl border border-white/[0.08] flex items-center gap-1.5">
                    {[0, 1, 2].map((i) => (
                      <motion.div
                        key={i}
                        className="w-1.5 h-1.5 rounded-full bg-amber-400/70"
                        animate={{ opacity: [0.25, 1, 0.25] }}
                        transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.2 }}
                      />
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div ref={bottomRef} />
          </main>

          <div className="h-px mx-3.5 bg-white/[0.06] flex-shrink-0" />

          <div className="flex-shrink-0 p-3">
            <PromptInputBox
              onSend={handleSend}
              isLoading={isLoading}
              placeholder="Ask Smriti anything from your vault…"
            />
          </div>
        </div>
      </motion.div>
    </div>
  )
}
