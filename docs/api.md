# Home Clip Board API

예시는 로컬 Go 서버와 `curl`, `jq`를 사용합니다. 저장소 루트에서 한 터미널에 `(cd server && go run ./cmd/server)`를 실행하고, 다른 터미널에서 아래 명령을 순서대로 실행하세요. 전송한 항목은 로컬 보드에 저장됩니다.

## 접속과 상태 확인

```bash
api=http://127.0.0.1:8080/api
curl -fsS "$api/health"
```

`GET /api/health`는 정상일 때 `200`과 `{"status":"ok"}`를 반환합니다.

- HTTP 개발 서버는 루프백 주소에서만 동작합니다. 브라우저에서는 보드를 연 출처와 같은 프로토콜·호스트·포트의 `/api`를 호출하세요. 개발 중에는 Vite가 요청을 Go 서버로 전달합니다.
- 서버는 `Origin`이 요청 대상과 다르거나 `Sec-Fetch-Site`가 `same-site` 또는 `cross-site`이면 `403`을 반환합니다.
- 앱에는 별도 로그인이나 API 토큰이 없습니다. API에 접근할 수 있는 기기는 모든 항목을 읽고 추가하거나 삭제할 수 있으므로 운영 시 Tailscale 접근 정책으로 허용 대상을 제한하세요.

## 텍스트 보내기

`POST /api/queue/text`에 JSON으로 `content`를 보냅니다. 서버는 앞뒤 공백을 제거하며 빈 문자열은 거부합니다.

```bash
curl -fsS -H 'Content-Type: application/json' \
  -d '{"content":"공유 메모"}' "$api/queue/text"
```

새 항목을 만들면 `201`과 함께 저장된 항목을 반환합니다. `size`는 바이트 수이고 `created_at`은 UTC 시각입니다.

```json
{
  "id": "4bb45f6a-0484-4509-aef1-d2d4f44e29c7",
  "type": "text",
  "content": "공유 메모",
  "size": 13,
  "created_at": "2026-01-01T00:00:00Z"
}
```

## 목록 검색과 페이지 이동

`GET /api/queue`는 전체 보드에서 조건에 맞는 항목을 찾은 뒤 최신순으로 한 페이지를 반환합니다. 생성 시각이 같으면 `id` 내림차순으로 정렬합니다.

```bash
curl -fsSG "$api/queue" --data-urlencode 'q=공유' \
  -d 'type=text' -d 'limit=20' -d 'offset=0'
```

| 매개변수 | 기본값 | 동작 |
|---|---|---|
| `type` | 전체 | `text`, `image`, `file` 중 하나로 제한합니다. 전체를 조회하려면 생략합니다. |
| `q` | 검색 안 함 | 텍스트 본문 전체와 첨부파일 이름에서 부분 문자열을 찾습니다. 앞뒤 공백과 영문 ASCII 대소문자를 무시합니다. `%`와 `_`는 문자 그대로 찾습니다. |
| `limit` | `100` | 한 번에 받을 개수입니다. 1~500 범위를 벗어나면 100을 적용합니다. |
| `offset` | `0` | 일치한 결과 중 앞에서 건너뛸 개수입니다. 음수는 0으로 처리합니다. |

이미지는 파일명을 저장하지 않으므로 `type=image`에서는 `q`를 비워 두세요. 파일 안의 내용은 검색하지 않습니다.

```json
{
  "items": [
    {
      "id": "4bb45f6a-0484-4509-aef1-d2d4f44e29c7",
      "type": "text",
      "preview": "공유 메모",
      "size": 13,
      "created_at": "2026-01-01T00:00:00Z"
    }
  ],
  "total": 1
}
```

`total`은 페이지를 나누기 전의 검색 결과 수입니다. `limit=20`이면 두 번째 페이지에는 `offset=20`을 사용합니다. 마지막 항목을 지나면 `items`는 빈 배열이고 `total`은 그대로입니다.

텍스트는 `preview`에 앞 80자까지 표시하며 더 길면 `…`를 붙입니다. 이미지에는 `thumb_url`, 첨부파일에는 `filename`이 포함됩니다. `GET /api/queue/{id}`로 상세 정보를 조회하면 텍스트의 전체 `content`를 받을 수 있습니다.

## 이미지와 파일 주고받기

요청마다 파일 하나를 `multipart/form-data`의 `file` 필드에 넣습니다.

| 요청 | 허용 범위 | `GET /api/queue/{id}/file` 응답 |
|---|---|---|
| `POST /api/queue/image` | JPEG·PNG·WebP·GIF, 장당 최대 10 MiB | 브라우저에 표시할 원본 이미지 |
| `POST /api/queue/file` | 일반 파일, 개당 최대 5 MB(5,000,000바이트) | `application/octet-stream`과 파일명이 담긴 `Content-Disposition: attachment` 헤더 |

아래 예시는 저장소의 공개 아이콘을 이미지로 보낸 뒤, 작은 텍스트 파일을 첨부파일로 올리고 확인합니다.

```bash
curl -fsS -F 'file=@web/public/pwa-192.png;type=image/png' "$api/queue/image"

id=$(printf 'hello\n' | curl -fsS -F 'file=@-;filename=example.txt' \
  "$api/queue/file" | jq -er '.id')
curl -fsS "$api/queue/$id"
curl -fsS "$api/queue/$id/file"
```

마지막 명령은 `hello`를 출력합니다. 바이너리 파일은 `curl`에 `-o`와 새 저장 파일명을 지정하세요. 서버는 첨부파일 이름에서 경로와 제어 문자를 제거합니다.

방금 올린 예시 첨부파일만 삭제하려면 다음 명령을 사용하세요. `DELETE /api/queue/{id}`는 성공 시 본문 없이 `204`를 반환합니다.

```bash
curl -fsS -i -X DELETE "$api/queue/${id:?첨부파일 ID가 필요합니다}"
```

## 중복 없이 다시 보내기

세 가지 POST 요청 모두 선택적으로 `Idempotency-Key` 헤더를 받습니다. 새 항목마다 하이픈을 포함한 36자 UUID를 생성하고, 응답이 끊겼을 때 같은 키와 같은 내용으로 다시 보내세요. 키가 없으면 전송할 때마다 새 항목이 생깁니다. 모든 자리가 0인 UUID는 사용할 수 없습니다.

| 상태 | 의미 |
|---|---|
| `201` | 새 항목을 저장했습니다. |
| `200` | 앞서 저장된 항목을 반환했습니다. 중복으로 추가하지 않습니다. |
| `409` | 같은 키에 다른 내용, 항목 유형, 이미지 MIME 유형 또는 첨부파일명을 사용했습니다. |
| `410` | 해당 키로 만든 항목을 이미 삭제했습니다. 재시도해도 복원되지 않습니다. |

오류 본문은 일반 텍스트 또는 `{"error":"…"}` 형식일 수 있으므로 먼저 상태 코드를 확인하세요.

- `400` — 유형이나 UUID가 잘못됐거나 텍스트가 비었거나 파일이 누락됐습니다. 지원하지 않는 이미지 형식이나 10 MiB 초과 이미지도 해당합니다.
- `404` — 요청한 항목이나 파일이 없습니다.
- `413` — 첨부파일이 5 MB를 넘거나 요청 본문 전체가 11 MiB를 넘었습니다.

## 실시간 변경 알림

별도 터미널에서 `GET /api/queue/events`에 연결한 뒤 다른 창에서 항목을 추가하거나 삭제해 보세요.

```bash
curl -fsSN http://127.0.0.1:8080/api/queue/events
```

`text/event-stream` 연결이 열리면 `: connected`가 표시됩니다. 변경 알림에는 항목 내용이 포함되지 않습니다.

```text
event: queue-changed
data: {}
```

처음 연결하거나 재연결할 때, 그리고 `queue-changed`를 받을 때 현재 검색 조건으로 목록을 다시 조회하세요. 25초마다 오는 `: keep-alive` 주석에는 응답할 필요가 없습니다. 터미널에서는 Ctrl+C로 연결을 종료합니다.

[처음으로](../README.md) · [개발 가이드](development.md)
