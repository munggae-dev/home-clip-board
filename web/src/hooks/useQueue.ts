import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, listQueue, openQueueEvents, queuePageSize, type QueueView } from '../api/client'

export function useQueue() {
  const [view, setView] = useState<QueueView>({ type: '', q: '', offset: 0 })
  const currentView = useRef(view)
  const activeList = useRef<AbortController | null>(null)
  const [result, setResult] = useState<{ view: QueueView; data: Awaited<ReturnType<typeof listQueue>> }>()
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const foregroundRefresh = useRef<(() => Promise<void>) | null>(null)
  const refresh = useCallback(async () => { await foregroundRefresh.current?.() }, [])

  // Only the list request changes with the filters. Keep the same SSE connection.
  useEffect(() => {
    if (currentView.current === view) return
    currentView.current = view
    activeList.current?.abort()
    void refresh()
  }, [refresh, view])

  useEffect(() => {
    let source: EventSource | undefined
    let lifetime: AbortController | undefined
    let initialFallback: number | undefined

    function disconnect() {
      window.clearTimeout(initialFallback)
      source?.close()
      source = undefined
      activeList.current?.abort()
      lifetime?.abort()
      lifetime = undefined
      foregroundRefresh.current = null
    }

    function connect() {
      if (document.visibilityState !== 'visible' || lifetime) return
      lifetime = new AbortController()
      const { signal } = lifetime
      let pending: Promise<void> | undefined
      let dirty = false

      // A change during a list request needs a fresh snapshot after that request.
      async function load() {
        setLoading(true)
        do {
          dirty = false
          const requested = currentView.current
          const controller = new AbortController()
          activeList.current = controller
          try {
            const data = await listQueue(requested, controller.signal)
            if (signal.aborted) return
            if (requested !== currentView.current) continue
            // Deleting the last item on a page can move the end of the list.
            if (requested.offset && requested.offset >= data.total) {
              const offset = Math.max(0, Math.ceil(data.total / queuePageSize) - 1) * queuePageSize
              setView(prev => prev === requested ? { ...prev, offset } : prev)
              continue
            }
            setResult({ view: requested, data })
            setListError(null)
          } catch (error) {
            if (signal.aborted) return
            if (requested !== currentView.current) continue
            setListError(error instanceof ApiError ? error.message : '목록을 불러오지 못했습니다.')
          } finally {
            if (activeList.current === controller) activeList.current = null
          }
        } while (dirty)
        pending = undefined
        setLoading(false)
      }

      function update() {
        if (signal.aborted) return Promise.resolve()
        if (pending) dirty = true
        else pending = load()
        return pending
      }

      foregroundRefresh.current = update
      try {
        source = openQueueEvents()
      } catch {
        void update()
        return
      }

      // An unavailable or buffered stream must not delay the first list indefinitely.
      let needsInitialList = true
      const loadInitial = () => {
        if (!needsInitialList || signal.aborted) return
        needsInitialList = false
        window.clearTimeout(initialFallback)
        void update()
      }
      initialFallback = window.setTimeout(loadInitial, 3000)
      source.onerror = loadInitial
      source.onopen = () => {
        if (signal.aborted) return
        needsInitialList = false
        window.clearTimeout(initialFallback)
        void update()
      }
      source.addEventListener('queue-changed', update)
    }

    function visibilityChanged() {
      if (document.visibilityState === 'visible') connect()
      else disconnect()
    }

    connect()
    document.addEventListener('visibilitychange', visibilityChanged)
    window.addEventListener('pagehide', disconnect)
    window.addEventListener('pageshow', connect)
    return () => {
      disconnect()
      document.removeEventListener('visibilitychange', visibilityChanged)
      window.removeEventListener('pagehide', disconnect)
      window.removeEventListener('pageshow', connect)
    }
  }, [])

  const data = result?.view === view ? result.data : undefined
  return {
    items: data?.items ?? [], total: data?.total ?? data?.items.length ?? 0,
    view, setView, loading: loading || (!data && !listError), listError, refresh,
  }
}
