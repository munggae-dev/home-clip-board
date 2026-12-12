# Home Clip Board

Tailscale로 연결한 PC와 휴대폰 사이에서 **텍스트, 이미지, 파일**을 주고받는 개인용 클립보드입니다. 서버 한 대에 설치하고 브라우저나 홈 화면 앱(PWA)에서 같은 보드를 엽니다. 열린 보드는 다른 기기에서 추가하거나 삭제한 항목을 실시간으로 반영합니다.

[사용법](docs/usage.md) · [설치와 운영](docs/operations.md) · [개발과 테스트](docs/development.md) · [API](docs/api.md) · [변경 이력](CHANGELOG.md)

## 내 기기로 파일 보내기

1. 두 기기에서 Tailscale을 켜고 같은 보드 주소를 엽니다.
2. PC에서 **파일 선택**으로 문서를 고르거나 입력 영역에 끌어놓습니다. 홈에서는 **선택 즉시 전송**됩니다.
3. 휴대폰의 **최근 항목**에서 **다운로드**를 누릅니다. 목록이 길면 **파일**을 선택하고 파일명 일부를 검색하세요.

| 최근 항목 | 파일명으로 검색 |
|:---:|:---:|
| <img src="docs/images/home.png" width="260" alt="최근 항목에 제주 여행 일정 PDF와 텍스트가 도착한 모습"> | <img src="docs/images/search.png" width="260" alt="파일 탭에서 제주를 검색해 일정과 지도 PDF 두 개를 찾은 모습"> |

| 보낼 내용 | 보내는 방법 | 받는 방법 |
|---|---|---|
| 텍스트 또는 링크 | 입력 후 **텍스트 추가** 또는 `Ctrl + Enter` | **복사** 또는 펼쳐서 읽기 |
| JPEG·PNG·WebP·GIF | 파일 선택, 드롭, 붙여넣기 · 장당 10 MiB | 미리보기, 복사, 다운로드 |
| PDF·ZIP 등 일반 파일 | 파일 선택, 드롭, 붙여넣기 · 개당 5 MB | 원래 파일명으로 다운로드 |

파일 붙여넣기는 브라우저가 지원할 때 사용할 수 있습니다. Android 공유 메뉴에서 보드로 보낸 항목은 [공유 확인 화면](docs/usage.md#휴대폰에서-pc로-사진-보내기)에서 **보내기**를 눌러 전송합니다.

## 처음 설치하기

보드에는 별도 로그인이 없습니다. **보드에 접근할 수 있는 기기는 모든 항목을 읽고 추가하거나 삭제할 수 있습니다.** Tailscale 접근 정책에서 서버의 TCP 8443에 접근할 기기와 사용자를 지정하세요.

서버에는 Git, Bash, Docker Engine 28 이상, Docker Compose 플러그인, Tailscale CLI, jq, curl, OpenSSL이 필요합니다. Tailscale 인증서를 발급할 수 없다면 `mkcert`도 준비하세요.

```bash
git clone https://github.com/munggae-dev/home-clip-board.git
cd home-clip-board
./run.sh
```

완료되면 `https://<서버의 MagicDNS 이름>:8443` 형태의 주소가 표시됩니다. `mkcert`를 사용했다면 [인증서 설정](docs/operations.md#인증서)을 먼저 확인하세요. 이미 사용 중인 보드는 [업데이트와 백업 절차](docs/operations.md)를 따르세요.

## 문서 안내

| 하고 싶은 일 | 문서 |
|---|---|
| 휴대폰에서 공유하기, 이전 항목 찾기, 실패한 파일만 다시 보내기 | [사용 가이드](docs/usage.md) |
| 서버 설치, 접속 범위 확인, 백업과 복원 | [운영 가이드](docs/operations.md) |
| 로컬에서 실행하고 코드 흐름과 테스트 확인 | [개발 가이드](docs/development.md) |
| curl로 클립 전송, 검색, 다운로드, 변경 알림 구독 | [API 명세와 예제](docs/api.md) |
| 버전별 변경점과 업데이트 시 주의사항 확인 | [변경 이력](CHANGELOG.md) |

[MIT 라이선스](LICENSE)
