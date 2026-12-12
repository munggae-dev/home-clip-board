import { createContext, useContext, useState, type PropsWithChildren } from 'react'
import { Link } from 'react-router-dom'
import { usePwaInstall } from '../hooks/usePwaInstall'
import './InstallBanner.css'

const hiddenKey = 'board.installBanner.hidden'
const InstallContext = createContext<ReturnType<typeof usePwaInstall> | null>(null)

// Keep the browser's one-shot install prompt when switching routes.
export function InstallProvider({ children }: PropsWithChildren) {
  const install = usePwaInstall()
  return <InstallContext.Provider value={install}>{children}</InstallContext.Provider>
}

function isHidden() {
  try {
    return localStorage.getItem(hiddenKey) === '1'
  } catch {
    return false
  }
}

export default function InstallBanner({ settings = false }: { settings?: boolean }) {
  const pwa = useContext(InstallContext)
  const [hidden, setHidden] = useState(isHidden)
  const [promptFailed, setPromptFailed] = useState(false)

  if (!pwa || pwa.standalone || (!settings && hidden)) return null

  function dismiss() {
    setHidden(true)
    try {
      localStorage.setItem(hiddenKey, '1')
    } catch {
      // Storage can be unavailable in private browsing.
    }
  }

  const instructions = (
    <p className="install-steps">
      {pwa.needsHttpsHint ? (
        <>Tailscale에 연결하고 보드의 HTTPS 주소를 열어 주세요.{' '}
          {!settings && <Link to="/settings">접속 설정</Link>}</>
      ) : pwa.ios ? (
        <>Safari에서 공유 버튼을 누르고 <strong>홈 화면에 추가</strong>를 선택하세요.</>
      ) : (
        <>Chrome 또는 Edge에서 주소창의 설치 아이콘이나 메뉴의 <strong>앱 설치</strong>를 선택하세요.</>
      )}
    </p>
  )

  const installButton = pwa.canInstall && !promptFailed && (
    <button
      type="button"
      className={settings ? 'btn primary' : 'install-action'}
      onClick={() => void pwa.install().catch(() => setPromptFailed(true))}
    >
      앱 설치
    </button>
  )

  if (settings) {
    return (
      <section className="card">
        <h2>보드 앱 설치</h2>
        {installButton || instructions}
      </section>
    )
  }

  return (
    <aside className="install-banner" aria-label="앱 설치 안내">
      {installButton || (
        <details open={promptFailed}>
          <summary className="install-action">앱 설치 방법</summary>
          {instructions}
        </details>
      )}
      <button type="button" className="install-dismiss" aria-label="설치 안내 닫기" onClick={dismiss}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="m3 3 10 10M13 3 3 13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
    </aside>
  )
}
