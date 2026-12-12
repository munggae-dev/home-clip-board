import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ApiError,
  deleteQueueItem,
  fileUrl,
  getQueueItem,
  queuePageSize,
  type QueueItemMeta,
} from '../api/client'
import { copyImageToClipboard } from '../lib/copy-image'
import { readIncomingData } from '../lib/input-files'
import Icon from '../components/Icon'
import InstallBanner from '../components/InstallBanner'
import QueueEntry from '../components/QueueEntry'
import QueueToolbar from '../components/QueueToolbar'
import Toast from '../components/Toast'
import { useClipUploads } from '../hooks/useClipUploads'
import { useQueue } from '../hooks/useQueue'
import { useToast } from '../hooks/useToast'

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable
}

export default function Home() {
  const { items, total, view, setView, loading, listError, refresh } = useQueue()
  const [text, setText] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<{ id: string; content?: string } | null>(null)
  const queueRef = useRef<HTMLElement>(null)
  const { toast, show: showToast } = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const dropRef = useRef<HTMLDivElement>(null)

  const clearSentDraft = useCallback((draft: string) => {
    setText(current => current === draft ? '' : current)
  }, [])
  const { status, uploading, submit, retry, dismiss } = useClipUploads(clearSentDraft, refresh)
  const hasFailures = Boolean(status?.failed.length)
  const uploadBlocked = uploading || hasFailures

  function handleAddText() {
    void submit({ text, fromDraft: true })
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(false)
    if (uploadBlocked) return
    void submit(readIncomingData(e.dataTransfer))
  }

  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      if (!e.clipboardData || (e.target instanceof HTMLInputElement && e.target.type === 'search')) return
      const payload = readIncomingData(e.clipboardData)
      if (payload.files.length) {
        e.preventDefault()
        if (!uploadBlocked) void submit({
          files: payload.files,
          text: e.target === textareaRef.current ? undefined : payload.text,
        })
      } else if (payload.text && !isTypingTarget(e.target)) {
        e.preventDefault()
        if (!uploadBlocked) void submit({ text: payload.text })
      }
    }

    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [submit, uploadBlocked])

  function onDragOver(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(true)
  }

  function onDragLeave(e: React.DragEvent) {
    if (dropRef.current?.contains(e.relatedTarget as Node)) return
    setDragOver(false)
  }

  async function handleExpand(item: QueueItemMeta) {
    if (expanded?.id === item.id) {
      setExpanded(null)
      return
    }
    const selection = { id: item.id }
    setExpanded(selection)
    if (item.type !== 'text') return
    try {
      const full = await getQueueItem(item.id)
      // A slower previous request must never replace another item's text.
      setExpanded(current => current === selection ? { id: item.id, content: full.content ?? item.preview ?? '' } : current)
    } catch (e) {
      setExpanded(current => current === selection ? null : current)
      setError(e instanceof ApiError ? e.message : '내용을 불러오지 못했습니다.')
    }
  }

  async function handleCopyText(item: QueueItemMeta) {
    try {
      const full = await getQueueItem(item.id)
      const content = full.content ?? ''
      try {
        await navigator.clipboard.writeText(content)
        showToast('텍스트가 복사되었습니다.')
      } catch {
        setExpanded({ id: item.id, content })
        showToast('복사 권한이 없습니다. 텍스트를 직접 선택하세요.', 'error')
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '복사에 실패했습니다.')
    }
  }

  async function handleCopyImage(item: QueueItemMeta) {
    if (!item.thumb_url) return
    setError(null)
    const result = await copyImageToClipboard(fileUrl(item.id))
    if (result.success) {
      showToast('이미지가 복사되었습니다.')
      return
    }
    setExpanded({ id: item.id })
    showToast('이미지 복사에 실패했습니다.', 'error')
  }

  async function handleDelete(id: string) {
    if (!confirm('이 항목을 삭제할까요?')) return
    setError(null)
    try {
      await deleteQueueItem(id)
      setExpanded(current => current?.id === id ? null : current)
      await refresh()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '삭제에 실패했습니다.')
    }
  }

  function goToPage(offset: number) {
    setExpanded(null)
    setView({ ...view, offset })
    queueRef.current?.focus({ preventScroll: true })
    queueRef.current?.scrollIntoView({ block: 'start' })
  }

  const busy = loading || uploading

  return (
    <main className="page home">
      <header className="page-header">
        <div className="board-title">
          <img src="/favicon.svg" alt="" width="32" height="32" />
          <h1>Home Clip Board</h1>
          <small className="board-version" title="실행 중인 웹 앱 버전">v{__APP_VERSION__}</small>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn secondary small"
            onClick={() => {
              setError(null)
              void refresh()
            }}
            disabled={busy} title="새로고침" aria-label="새로고침"
          >
            <Icon name="refresh" /><span>새로고침</span>
          </button>
          <Link to="/settings" className="btn secondary small" title="설정" aria-label="설정">
            <Icon name="settings" /><span>설정</span>
          </Link>
        </div>
      </header>
      <InstallBanner />

      {(error || listError) && (
        <p className="banner err" role="alert">
          {error || listError}
        </p>
      )}
      {status && (
        <div className={`banner ${hasFailures || status.excluded.length ? 'warn' : 'ok'}`}>
          <span role="status">
            {status.total}개 중 {status.sent}개 전송{uploading ? ' 중…' : status.sent === status.total ? ' 완료' : ''}
            {status.excluded.length > 0 && ` · ${status.excluded.length}개 제외`}
            {hasFailures && ` · ${status.failed.length}개 실패`}
          </span>
          {!uploading && !hasFailures && (
            <button type="button" className="dismiss-status" onClick={dismiss} aria-label="전송 결과 닫기">
              <Icon name="close" />
            </button>
          )}
          {status.excluded.length > 0 && (
            <ul>
              {status.excluded.map((reason, index) => <li key={index}>{reason}</li>)}
            </ul>
          )}
          {hasFailures && !uploading && (
            <>
              <ul>
                {status.failed.map(({ item, reason }) => (
                  <li key={item.id}>{typeof item.value === 'string' ? '텍스트' : item.value.name} · {reason}</li>
                ))}
              </ul>
              <div className="btn-row">
                <button type="button" className="btn secondary small" onClick={() => void retry()}>
                  실패한 {status.failed.length}개 다시 보내기
                </button>
                <button type="button" className="btn secondary small" onClick={dismiss}>
                  재시도 취소
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {toast && <Toast message={toast.message} variant={toast.variant} />}

      <section className="card add-section" aria-label="항목 추가">
        <div
          ref={dropRef}
          className={`dropzone${dragOver ? ' dropzone-active' : ''}${uploading ? ' dropzone-busy' : ''}`}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={handleDrop}
          onClick={(e) => {
            if (uploadBlocked || (e.target as HTMLElement).closest('textarea, button, a, input')) return
            fileRef.current?.click()
          }}
          role="region"
          aria-label="파일 드롭 또는 붙여넣기 영역"
        >
          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            disabled={uploadBlocked}
            onChange={(e) => {
              if (e.target.files) void submit({ files: Array.from(e.target.files) })
              e.target.value = ''
            }}
          />

          <textarea
            ref={textareaRef}
            className="textarea dropzone-textarea"
            rows={1}
            aria-label="보낼 텍스트"
            placeholder="텍스트 입력 또는 붙여넣기"
            value={text}
            disabled={uploading}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault()
                void handleAddText()
              }
            }}
          />

          <div className="compose-actions">
            <button type="button" className="btn secondary" onClick={() => fileRef.current?.click()}
              aria-describedby="upload-hint" disabled={uploadBlocked}>
              <Icon name="attach" />파일 선택
            </button>
            <button type="button" className="btn primary" onClick={handleAddText}
              title="Ctrl 또는 ⌘ + Enter" disabled={!text.trim() || uploadBlocked}>
              {uploading ? '전송 중…' : '텍스트 추가'}
            </button>
          </div>
          <p className="upload-limits" id="upload-hint">
            <span>선택<span className="desktop-only">·드롭</span> 즉시 전송</span>
            <span>파일 5 MB · 이미지 10 MiB</span>
          </p>
        </div>
      </section>

      <section className="queue-section" ref={queueRef} tabIndex={-1} aria-labelledby="recent-title">
        <QueueToolbar view={view} setView={setView} total={total} loading={loading} />
        {items.length === 0 && !loading && !listError && (
          <p className="empty" role="status">
            {view.q ? '검색 결과가 없습니다. 다른 검색어를 입력해 보세요.' :
              view.type ? '이 유형의 항목이 없습니다.' : '아직 항목이 없습니다. 텍스트나 파일을 보내 보세요.'}
          </p>
        )}
        <ul className="queue-list" aria-busy={loading}>
          {items.map(item => (
            <QueueEntry key={item.id} item={item}
              expanded={expanded?.id === item.id} content={expanded?.content}
              onToggle={() => void handleExpand(item)}
              onCopy={() => void (item.type === 'image' ? handleCopyImage(item) : handleCopyText(item))}
              onDelete={() => void handleDelete(item.id)}
            />
          ))}
        </ul>
        {total > queuePageSize && (
          <nav className="queue-pages" aria-label="항목 페이지">
            <button type="button" className="btn secondary" disabled={loading || view.offset === 0}
              onClick={() => goToPage(view.offset - queuePageSize)}>이전</button>
            <span>{view.offset + 1}–{view.offset + items.length} / {total}</span>
            <button type="button" className="btn secondary" disabled={loading || view.offset + items.length >= total}
              onClick={() => goToPage(view.offset + queuePageSize)}>다음</button>
          </nav>
        )}
      </section>
    </main>
  )
}
