import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import type { QueueView } from '../api/client'
import Icon from './Icon'

const types = [
  ['', '전체'], ['text', '텍스트'], ['image', '이미지'], ['file', '파일'],
] as const

type Props = {
  view: QueueView
  setView: Dispatch<SetStateAction<QueueView>>
  total: number
  loading: boolean
}

export default function QueueToolbar({ view, setView, total, loading }: Props) {
  const [input, setInput] = useState(view.q)
  const query = input.trim()
  const images = view.type === 'image'

  useEffect(() => {
    if (images || query === view.q) return
    const timer = window.setTimeout(() => {
      setView(prev => ({ ...prev, offset: 0, q: query }))
    }, query ? 250 : 0)
    return () => window.clearTimeout(timer)
  }, [images, query, setView, view.q])

  return (
    <>
      <div className="queue-heading">
        <h2 id="recent-title">최근 항목 <span aria-live="polite">{!loading && total}</span></h2>
        {!images && (
          <label className="queue-search">
            <Icon name="search" />
            <input
              type="search"
              aria-label="텍스트 또는 파일명 검색"
              placeholder={view.type === 'file' ? '파일명 검색' : view.type === 'text' ? '텍스트 검색' : '텍스트·파일명 검색'}
              autoComplete="off"
              spellCheck={false}
              value={input}
              onChange={event => setInput(event.target.value)}
              onKeyDown={event => {
                if (event.nativeEvent.isComposing) return
                if (event.key === 'Escape') setInput('')
                if (event.key === 'Enter' && query !== view.q) setView({ ...view, q: query, offset: 0 })
              }}
            />
          </label>
        )}
      </div>
      <div className="queue-filters" role="group" aria-label="항목 유형">
        {types.map(([type, label]) => (
          <button type="button" key={type} aria-pressed={view.type === type}
            onClick={() => {
              if (view.type !== type) setView({ type, q: type === 'image' ? '' : query, offset: 0 })
            }}>
            {label}
          </button>
        ))}
      </div>
    </>
  )
}
