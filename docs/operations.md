# 설치와 운영

기본 [Compose 구성](../docker-compose.yml)과 [실행 스크립트](../run.sh)를 기준으로 합니다. 명령은 별도 안내가 없으면 저장소 루트에서 Bash로 실행하세요.

## 처음 설치할 때

1. 서버와 접속 기기를 같은 Tailscale 네트워크에 연결합니다. 서버에 MagicDNS 이름이 있고 접근 정책에서 허용된 기기가 서버의 TCP 8443에 접속할 수 있어야 합니다.
2. [설치 준비물](../README.md#처음-설치하기)을 준비합니다. 실행 계정으로 Docker와 Tailscale Serve를 제어할 수 있는지 확인합니다.
3. 아래 명령으로 서버 상태와 기존 경로를 확인합니다. 다른 서비스가 8443을 사용 중이라면 먼저 경로 충돌을 해결하세요.

```bash
docker version --format '{{.Server.Version}}'
docker compose version
tailscale status --json | jq '{state: .BackendState, dns: .Self.DNSName}'
tailscale serve status
tailscale funnel status
```

`docker compose version`이 실패하면 Compose 플러그인 설치와 Docker CLI의 플러그인 경로를 확인하세요. Linux에서는 `/usr/libexec/docker/cli-plugins/docker-compose version`으로 플러그인 자체가 실행되는지도 확인할 수 있습니다. 설치 경로는 환경에 따라 다릅니다. `./run.sh`를 쓰려면 `docker compose` 형식으로 실행할 수 있어야 합니다.

```bash
./run.sh
```

스크립트는 포트 충돌을 확인한 후 인증서를 준비하고 컨테이너를 빌드·시작합니다. 로컬 HTTPS가 정상일 때 Tailscale Serve를 연결하고 보드 주소로 상태와 버전을 확인합니다.

### 인증서

- `data/certs/cert.pem`과 `data/certs/key.pem`이 있으면 재사용합니다. 컨테이너에는 `/app/tls`로 읽기 전용 마운트합니다.
- 새 인증서가 필요하면 [setup-tls.sh](../scripts/setup-tls.sh)가 Tailscale 인증서 발급을 시도합니다. 실패하면 `mkcert`를 사용하며, 이때 서버의 신뢰 저장소를 변경하는 `mkcert -install`이 실행됩니다.
- `mkcert`를 쓴 경우에만 **공개 CA 파일 `data/certs/rootCA.pem`** 을 신뢰할 수 있는 경로로 기기에 전달해 설치합니다. 서버 키 `key.pem`과 CA 개인 키는 공유하지 마세요.
- 만료일은 `openssl x509 -in data/certs/cert.pem -noout -dates`로 확인합니다. 인증서 재발급과 컨테이너 업데이트를 함께 진행하려면 `REFRESH_TLS=1 ./run.sh`를 실행합니다. 인증서 발급 방식이 달라졌다면 기기에서 HTTPS 연결을 다시 확인하세요.

## 정상 동작 확인

```text
허용된 기기 → Tailscale Serve TCP 8443 → 호스트 127.0.0.1:18443 → 보드 컨테이너 HTTPS 8443
```

보드가 TLS를 직접 처리합니다. Docker가 호스트에 게시하는 포트는 IPv4 루프백 하나입니다. 호스트에서 실행되는 프로그램도 이 포트에 접근할 수 있습니다. 보드는 로그인 없이 같은 데이터를 공유하므로 Funnel이나 공개 프록시로 연결하지 마세요.

```bash
docker inspect --format '{{.State.Health.Status}}' home-clip-board
docker port home-clip-board
tailscale serve status
tailscale funnel status
```

정상이라면 컨테이너는 `healthy`이고 포트 출력은 `8443/tcp -> 127.0.0.1:18443` 한 줄입니다. Serve의 TCP 8443은 이 루프백 포트로 향하고 해당 포트에 Funnel이 활성화되어 있지 않아야 합니다.

아래 명령은 인증서의 호스트명을 유지하면서 백엔드와 Tailscale 주소를 각각 확인합니다. 마지막에 배포 버전이 저장소 버전과 같으면 `true`가 출력됩니다.

```bash
(
  set -euo pipefail
  dns=$(tailscale status --json | jq -er '.Self.DNSName | rtrimstr(".") | select(length > 0)')
  url="https://$dns:8443"
  ca=()
  if [[ -s data/certs/rootCA.pem ]] && openssl verify -CAfile data/certs/rootCA.pem data/certs/cert.pem >/dev/null 2>&1; then
    ca=(--cacert data/certs/rootCA.pem)
  fi
  get=(curl -fsS --noproxy '*' --connect-timeout 5 --max-time 10 "${ca[@]}")
  "${get[@]}" --connect-to "$dns:8443:127.0.0.1:18443" "$url/api/health" | jq -e '.status == "ok"'
  "${get[@]}" "$url/api/health" | jq -e '.status == "ok"'
  "${get[@]}" "$url/version.json" | jq -e --arg v "$(jq -er '.version' web/package.json)" '.version == $v'
)
```

마지막으로 허용된 기기 두 대에서 작은 예시 파일을 전송하고 파일명 검색, 다운로드, 삭제가 양쪽에 반영되는지 확인하세요. 같은 LAN에서의 직접 접속 차단 여부는 Tailscale을 끈 별도 기기에서 서버 LAN 주소의 8080·8443·18443 포트로 따로 확인합니다.

## 백업

SQLite의 `data.db`에는 텍스트와 파일 정보가, `uploads/`에는 원본이 들어 있습니다. 둘 다 컨테이너의 `/app/data`에 연결한 `clip-board-data` 볼륨에 있습니다. 저장소 복사만으로는 이 데이터가 백업되지 않습니다.

다음 예시는 **실행 중인 보드를 잠시 멈춥니다.** 전송이 없는 시간에 실행하세요. 백업 전용 컨테이너가 읽기 전용으로 데이터를 복사하고, 작업이 끝나거나 명령이 실패하면 원래 컨테이너를 다시 시작합니다. 백업 폴더에는 개인 자료가 들어 있으니 접근 권한을 제한하세요.

```bash
(
  set -euo pipefail
  umask 077
  board=home-clip-board
  backup=$(mktemp -d "$HOME/board-backup.XXXXXXXX")
  echo "$backup"
  image=$(docker inspect --format '{{.Image}}' "$board")
  test "$(docker inspect --format '{{.State.Running}}' "$board")" = true
  tag="home-clip-board:backup-$(basename "$backup" | cut -d. -f2)"
  docker image tag "$image" "$tag"
  printf '%s\n' "$tag" > "$backup/image-tag"
  docker stop "$board"
  trap 'docker start "$board" >/dev/null' EXIT
  docker run --rm --network none --volumes-from "$board:ro" --entrypoint sh "$image" \
    -ec 'cd /app/data && test -f data.db && test -d uploads && tar -cf - data.db* uploads' \
    | gzip > "$backup/board.tar.gz"
  cd "$backup"
  sha256sum board.tar.gz image-tag > SHA256SUMS
  sha256sum -c SHA256SUMS
)
```

첫 줄에 출력된 폴더를 기록하고 보드가 다시 `healthy`가 되는지 확인하세요. 이 방법은 기존 Docker 이미지에 로컬 태그를 붙입니다. 다른 호스트로 옮길 때는 이미지와 TLS 설정도 별도로 준비해야 합니다. 백업에 인증서와 Docker 이미지 본체는 포함되지 않습니다.

## 업데이트

1. 백업과 재기동을 확인합니다. `git status --short`에 로컬 변경이 있으면 먼저 별도로 보존합니다.
2. 처음 설치한 디렉터리에서 같은 Compose 프로젝트 이름으로 실행합니다. 프로젝트 이름이 달라지면 다른 볼륨에 연결될 수 있습니다.

```bash
git pull --ff-only && ./run.sh
```

3. [정상 동작 확인](#정상-동작-확인)을 반복합니다. 브라우저의 **설정 → 웹 앱 버전**에서 실행 중인 버전과 서버 배포 버전을 비교하세요.

업데이트 후 문제가 생기면 원본 볼륨을 보존하세요. `docker compose down -v`는 데이터 볼륨까지 제거할 수 있습니다. 이전 버전에서 현재 DB를 읽을 수 있는지 불확실하다면 아래 절차로 백업본을 먼저 시험합니다.

## 복원 연습

위 백업 절차에서 만든 폴더를 사용합니다. 이전 백업에 `image-tag` 대신 `initial-image.id`가 있으면 해당 이미지 ID를 사용합니다. 현재 보드와 분리된 **새 볼륨**에서 백업 당시 이미지를 실행합니다. 외부에 포트를 열지 않고 임시 컨테이너 내부에서만 조회합니다.

```bash
(
  set -euo pipefail
  read -r -p '백업 폴더의 절대 경로를 입력하세요 > ' backup
  cd "$backup"
  sha256sum -c SHA256SUMS
  if [[ -s image-tag ]]; then
    image=$(cat image-tag)
  else
    image=$(cat initial-image.id)
  fi
  docker image inspect "$image" >/dev/null
  volume=$(docker volume create)
  echo "복원한 볼륨 $volume"
  docker run --rm -i --network none -v "$volume:/app/data" --entrypoint sh "$image" \
    -ec 'cd /app/data && tar -xzf - && test -f data.db && test -d uploads' < board.tar.gz
  check=$(docker run -d --rm --network none --no-healthcheck -v "$volume:/app/data" \
    -e LISTEN_HOST=127.0.0.1 -e PORT=8080 "$image")
  trap 'docker stop "$check" >/dev/null' EXIT
  for attempt in {1..10}; do
    if docker exec "$check" wget -qO- http://127.0.0.1:8080/api/health >/dev/null; then break; fi
    sleep 1
  done
  page=$(docker exec "$check" wget -qO- 'http://127.0.0.1:8080/api/queue?limit=100')
  printf '%s' "$page" | jq -e '{total, returned: (.items | length)}'
  id=$(printf '%s' "$page" | jq -r 'first(.items[] | select(.type == "file" or .type == "image") | .id) // empty')
  if [[ -n "$id" ]]; then
    docker exec "$check" wget -qO- "http://127.0.0.1:8080/api/queue/$id/file" | sha256sum
  fi
)
```

v1.2.0에서는 `total`을 백업 당시 항목 수와 대조합니다. 이전 버전에서 `total`은 비어 있을 수 있습니다. 첫 100개 중 파일이나 이미지가 있으면 가장 최근 파일 한 개를 내려받아 SHA-256을 출력합니다. 보관한 원본의 해시와 비교하세요. 시험 컨테이너는 종료되고 새 볼륨은 남습니다.

## 복원한 볼륨으로 전환

**이 단계는 운영 보드의 데이터를 백업 시점으로 바꿉니다.** 이후에 추가된 항목은 기존 볼륨에만 남습니다. 기존 볼륨 이름을 기록하고 새 볼륨과 앱 버전의 호환성을 확인한 뒤 진행하세요.

1. `docker inspect --format '{{range .Mounts}}{{println .Name .Destination}}{{end}}' home-clip-board`에서 `/app/data`에 연결된 기존 볼륨 이름을 확인합니다.
2. 아래 내용을 저장소 밖의 `$HOME/board-restore.yml`에 작성합니다. `RESTORED_VOLUME`을 복원 연습에서 출력된 새 볼륨 이름으로 바꿉니다.

```yaml
volumes:
  clip-board-data:
    external: true
    name: RESTORED_VOLUME
```

3. Linux에서 아래 명령으로 설정을 확인합니다. 출력의 `volumes.clip-board-data.name`이 새 볼륨 이름과 일치해야 합니다.

```bash
export COMPOSE_FILE="$PWD/docker-compose.yml:$HOME/board-restore.yml"
docker compose config
```

4. 확인 후 같은 터미널에서 `./run.sh`를 실행합니다. 이 명령은 **현재 소스**로 빌드합니다. 이전 앱 버전까지 복구해야 한다면 해당 버전의 소스를 먼저 준비하세요.
5. [정상 동작 확인](#정상-동작-확인)을 마치고 검색·원본 다운로드를 검사합니다. 이후 업데이트에도 같은 `COMPOSE_FILE` 설정을 유지하세요. 기본 구성으로 설치한 원래 볼륨으로 돌아가려면 `unset COMPOSE_FILE` 후 `docker compose config`에서 기존 이름을 확인하고 `./run.sh`를 다시 실행합니다.

## 증상별 확인 순서

| 증상 | 확인할 곳 |
|---|---|
| 새 컨테이너가 시작되지 않음 | `docker logs --tail 50 home-clip-board`에서 TLS 파일, DB 경로, 쓰기 권한과 포트 오류를 확인합니다. |
| 로컬 HTTPS는 정상인데 다른 기기에서 실패 | 양쪽 Tailscale 연결, MagicDNS 이름, Serve 8443 경로, 접근 정책, 해당 기기의 인증서 신뢰를 차례로 확인합니다. |
| 업데이트 후 목록이 비어 있음 | 추가 전송을 멈추고 Compose 프로젝트 이름과 실제 `/app/data` 볼륨을 백업 전 기록과 비교합니다. 검색어와 필터도 확인합니다. |
| 목록은 보이는데 파일만 받지 못함 | DB와 같은 시점의 `uploads/`가 복원됐는지 확인합니다. 운영 볼륨 위에 바로 압축을 풀지 마세요. |
| 페이지 버전 또는 모바일 공유 목록이 다름 | [사용 가이드](usage.md#앱-설치와-버전-확인)의 브라우저 및 설치 패키지 확인 절차를 따릅니다. |

[처음으로](../README.md) · [개발 가이드](development.md) · [API 문서](api.md)
