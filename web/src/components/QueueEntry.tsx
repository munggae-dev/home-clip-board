import { fileUrl, type QueueItemMeta } from '../api/client'
import { formatSize } from '../lib/input-files'
import Icon from './Icon'

const labels = { text: '텍스트', image: '이미지', file: '파일' }
const dateFormat = new Intl.DateTimeFormat('ko-KR', {
  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
})

type Props = {
  item: QueueItemMeta
  expanded: boolean
  content: string | undefined
  onToggle: () => void
  onCopy: () => void
  onDelete: () => void
}

export default function QueueEntry({ item, expanded, content, onToggle, onCopy, onDelete }: Props) {
  const { type, id, filename, size } = item
  const detailsId = 'details-' + id
  const time = dateFormat.format(new Date(item.created_at))
  const description = filename || item.preview || `${time} ${labels[type]}`
  const preview = (
    <>
      {type === 'image' && item.thumb_url && (
        <img src={fileUrl(id)} alt="" className="thumb" loading="lazy" />
      )}
      <span className="queue-item-body">
        <span className="meta">
          <span className={`badge ${type}`}>{labels[type]}</span>
          <time dateTime={item.created_at}>{time}</time>
          {size !== undefined && <span>· {formatSize(size)}</span>}
        </span>
        {type === 'text' && <span className="preview">{item.preview || '(빈 텍스트)'}</span>}
        {type === 'file' && <bdi className="preview">{filename}</bdi>}
      </span>
    </>
  )

  return (
    <li className="queue-item">
      {type === 'file' ? (
        <div className="queue-item-main file">{preview}</div>
      ) : (
        <button type="button" className={`queue-item-main ${type}`} onClick={onToggle}
          aria-expanded={expanded} aria-controls={expanded ? detailsId : undefined}
          aria-label={`${description} ${expanded ? '접기' : '펼치기'}`}>
          {preview}
          <Icon name="more" />
        </button>
      )}
      <div className="queue-item-actions">
        {type !== 'file' && (
          <button type="button" className="btn secondary small" onClick={onCopy} aria-label={`${description} 복사`}>
            <Icon name="copy" size={16} />복사
          </button>
        )}
        {type !== 'text' && (
          <a className="btn secondary small" href={fileUrl(id)}
            download={filename || `clip-${id}`} aria-label={`${description} 다운로드`}>
            <Icon name="download" size={16} />다운로드
          </a>
        )}
        {type === 'image' && (
          <a className="btn secondary small" href={fileUrl(id)} target="_blank" rel="noreferrer">새 탭</a>
        )}
        <button type="button" className="btn delete-item" title="삭제" aria-label={`${description} 삭제`} onClick={onDelete}>
          <Icon name="trash" />
        </button>
      </div>
      {expanded && type === 'text' && (
        content === undefined ? <span id={detailsId} role="status">불러오는 중…</span> :
          <textarea id={detailsId} className="expanded-text" aria-label="전체 텍스트" readOnly value={content} rows={6} />
      )}
      {expanded && type === 'image' && (
        <div className="expanded-image" id={detailsId}>
          <img src={fileUrl(id)} alt={description} className="expanded-image-img" />
          <p className="expanded-image-hint">복사가 안 되면 이미지를 우클릭하거나 길게 눌러 복사하세요.</p>
        </div>
      )}
    </li>
  )
}
