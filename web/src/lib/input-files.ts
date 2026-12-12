const IMAGE_TYPES = /^image\/(jpeg|png|webp|gif)$/i

export function fileKind(file: File): 'image' | 'file' {
  return IMAGE_TYPES.test(file.type) ? 'image' : 'file'
}

export function fileIssue(file: File): string | undefined {
  if (fileKind(file) === 'image') {
    if (file.size > 10 * 1024 * 1024) return '이미지는 10 MiB까지 보낼 수 있습니다.'
  } else if (file.size > 5_000_000) {
    return '첨부파일은 5 MB까지 보낼 수 있습니다.'
  }
}

export function formatSize(bytes: number) {
  if (bytes < 1000) return `${bytes} B`
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1)} KB`
  return `${(bytes / 1_000_000).toFixed(1)} MB`
}

export function readIncomingData(dt: DataTransfer) {
  const files = Array.from(dt.files)
  if (!files.length) {
    for (const item of Array.from(dt.items)) {
      if (item.kind !== 'file') continue
      const file = item.getAsFile()
      if (file) files.push(file)
    }
  }
  return { files, text: dt.getData('text/plain').trim() }
}
