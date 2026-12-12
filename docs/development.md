# 개발과 테스트

## 로컬 실행

[Dockerfile](../Dockerfile)과 같은 Go 1.26, Node.js 24와 npm을 권장합니다. 저장소 루트에서 터미널 두 개를 열고 각각 실행하세요.

```bash
# 터미널 1 · Go API
cd server
go run ./cmd/server
```

```bash
# 터미널 2 · React 앱
cd web
npm ci
npm run dev
```

브라우저에서 [로컬 보드](http://127.0.0.1:3000)를 엽니다. Vite가 API 요청을 루프백의 8080 포트로 전달해 브라우저에서는 같은 출처로 통신합니다. 기본 개발 데이터는 `server/data.db`와 `server/uploads/`에 생깁니다. 별도 데이터로 시험하려면 Go 서버를 시작할 때 `DB_PATH`와 `UPLOAD_DIR`을 함께 지정하세요.

### 서버 환경 변수

경로는 Go 프로세스의 작업 디렉터리를 기준으로 해석합니다. `TLS_CERT`와 `TLS_KEY`를 함께 설정하면 HTTPS 포트만 사용합니다. 한쪽만 설정하거나 TLS 없이 루프백 이외의 주소를 지정하면 서버가 시작되지 않습니다.

| 변수 | Go 서버 기본값 | [Compose](../docker-compose.yml) 설정 |
|---|---|---|
| `LISTEN_HOST` | `127.0.0.1` | 컨테이너 내부 `0.0.0.0` |
| `PORT` / `HTTPS_PORT` | `8080` / `8443` | HTTPS `8443`을 호스트 `127.0.0.1:18443`에 게시 |
| `DB_PATH` | `./data.db` | `/app/data/data.db` |
| `UPLOAD_DIR` | `./uploads` | `/app/data/uploads` |
| `STATIC_DIR` | `../web/dist` | `/app/web/dist` |
| `TLS_CERT` / `TLS_KEY` | 미설정 | `/app/tls/cert.pem` / `/app/tls/key.pem` |

## 코드에서 데이터 흐름 따라가기

```mermaid
flowchart LR
    A["보내는 기기"] -->|POST| B["Go API"]
    B -->|본문과 메타데이터| C[(SQLite)]
    B -->|이미지와 첨부파일| D["uploads/"]
    B -->|저장 후 SSE 알림| E["받는 기기"]
    E -->|목록 조회 또는 다운로드| B
```

1. **화면과 전송** — [main.tsx](../web/src/main.tsx)가 서비스 워커를 등록하고 [App.tsx](../web/src/App.tsx)가 홈·공유·설정 화면을 연결합니다. 홈과 공유 화면 모두 [useClipUploads.ts](../web/src/hooks/useClipUploads.ts)에서 항목별 요청 ID를 만들고 [client.ts](../web/src/api/client.ts)로 전송합니다. 같은 내용을 재시도할 때는 실패한 항목의 ID를 재사용합니다.
2. **저장** — [main.go](../server/cmd/server/main.go)가 SQLite를 열고 Fiber에 출처 검사와 [핸들러](../server/internal/handler/handler.go)를 등록합니다. 핸들러는 이미지와 첨부파일의 원본을 UUID 기반 이름으로 디스크에 기록합니다. [store.go](../server/internal/store/store.go)의 `Insert`는 항목과 요청 ID를 같은 트랜잭션에 저장해 중복 생성을 막습니다.
3. **검색과 페이지 이동** — [QueueToolbar.tsx](../web/src/components/QueueToolbar.tsx)에서 유형이나 검색어를 바꾸면 [useQueue.ts](../web/src/hooks/useQueue.ts)가 이전 조회를 취소하고 첫 페이지부터 다시 요청합니다. `ListFiltered`는 텍스트 본문과 첨부파일명을 검색하고 같은 트랜잭션에서 전체 일치 건수와 현재 페이지를 조회합니다. 웹은 한 번에 100개씩 표시합니다.
4. **실시간 동기화** — 추가·삭제가 성공하면 [events.go](../server/internal/handler/events.go)가 서버 전송 이벤트(SSE)로 클립 내용 없이 `queue-changed`를 보냅니다. `useQueue`는 현재 검색 조건으로 목록을 갱신합니다. 필터를 바꿔도 연결을 유지하고 화면이 숨겨지면 연결을 닫습니다.
5. **외부 앱에서 공유** — [vite.config.ts](../web/vite.config.ts)의 `share_target`과 [share-target.js](../web/public/share-target.js)가 같은 multipart 필드명 `images`를 사용합니다. 기존 설치본과 호환되도록 일반 파일도 이 필드로 받습니다. 서비스 워커는 공유 요청으로 열린 창에 파일을 전달하고 [Share.tsx](../web/src/pages/Share.tsx)는 사용자가 보내기를 눌러야 업로드를 시작합니다.

## 변경 검증

저장소 루트에서 실행합니다. `go test -race`에는 cgo와 C 컴파일러가 필요합니다.

```bash
(cd server && go test -race ./... && go vet ./...)
(cd web && npm ci && npm run lint && npm run build)
(cd web && npm audit && npm audit --omit=dev)
```

서버 테스트는 [검색·페이지 이동](../server/cmd/server/queue_test.go), [첨부파일과 DB 마이그레이션](../server/cmd/server/attachment_test.go), [중복 재시도](../server/internal/handler/retries_test.go), [SSE 알림](../server/internal/handler/events_test.go)을 다룹니다. 브라우저에서는 다음 항목을 별도로 확인하세요.

- 창 두 개를 나란히 열고 한쪽에서 한글 이름의 파일을 추가·삭제합니다. 다른 창에서 필터가 유지되고 새로고침 없이 목록이 바뀌는지, 다운로드한 이름과 내용이 원본과 같은지 확인합니다.
- 검색창에 붙여넣은 문구가 새 항목으로 전송되지 않는지, 키보드로 긴 텍스트를 펼치고 닫을 수 있는지 확인합니다.
- PWA를 변경했다면 웹 빌드 후 Go 서버를 다시 시작하고 [빌드된 보드](http://127.0.0.1:8080)에서 서비스 워커 등록을 확인합니다. Android 공유 목록 등록은 실제 설치된 앱에서 따로 확인합니다.

## 의존성과 버전 관리

[package.json](../web/package.json)의 `overrides`는 `workbox-build@7.4.1`에만 `glob@^14.0.9`를 적용합니다. Workbox가 지정한 `^11.0.1` 범위에는 감사에서 지적된 문제의 수정판이 없습니다. Workbox가 파일을 수집할 때 쓰는 `globSync` 호출은 14.0.9에서도 동작하며, 적용 전후 같은 소스의 빌드 결과가 일치했습니다.

Workbox를 갱신할 때는 격리된 작업본에서 이 설정을 제거하고 `web`에서 `npm install --package-lock-only`로 잠금 파일을 갱신합니다. 위 검사를 다시 실행하고 `npm ls workbox-build glob`으로 설치 버전을 확인하세요. 빌드한 `web/dist/sw.js`의 사전 캐시 목록과 공유 스크립트 로드 여부도 이전 빌드와 비교합니다.

릴리스 번호는 `web/package.json`의 `version`에서 읽습니다. 예를 들어 패치 릴리스는 `web`에서 `npm version patch --no-git-tag-version`으로 올립니다. 두 패키지 파일의 버전과 빌드 후 화면 표시, `web/dist/version.json`, 매니페스트의 `launcher_version`이 일치하는지 확인하세요.

커밋 전 `git status --short`와 `git diff --cached`로 변경 범위를 확인하세요. 인증서·개인 키, 환경 파일의 비밀값, `server/data.db*`, 업로드 원본, 실제 클립이 담긴 로그·화면 캡처는 제외합니다. 기본 제외 경로는 [.gitignore](../.gitignore)에 있습니다.

[처음으로](../README.md) · [API 문서](api.md) · [운영 가이드](operations.md)
