# seungil.kim

Seungil Kim의 개인 링크 페이지입니다. Caelum, Ember, Pelagos, Vesper 네 행성을 선택할 수 있습니다. 드래그로 회전하고 길게 눌러 워프합니다. 사운드는 방문자가 직접 켤 때 시작합니다.

## 실행

Node.js와 Python 3이 있으면 별도의 패키지 설치 없이 작업할 수 있습니다.

```sh
node tools/page.mjs
node tools/check.mjs
python3 -m http.server 8080 --directory dist
```

브라우저에서 [로컬 홈페이지](http://localhost:8080/)를 엽니다. 정적 호스팅은 `dist/`를 문서 루트로 사용합니다. 세로 화면에는 별도 배경을 씁니다. 데이터 절약 모드와 2G에서는 작은 배경과 인라인 미리보기로 시작하고 첫 조작 때 행성 지도를 불러옵니다.

## 수정

| 수정할 내용 | 파일 |
| --- | --- |
| 프로필, 링크, 아이콘, 메타데이터 | `source/index.html` |
| 반응형 레이아웃, 타이포그래피, 별빛 | `source/style.css` |
| 회전, 확대, 전환, 렌더링, 키보드 조작 | `dist/scene.js` |
| GPU 셰이더, 소프트웨어 렌더러 | `dist/planet.frag`, `dist/software.js` |
| 시계, 이메일 복사, 알림 | `dist/interface.js` |
| 행성별 배경음, 효과음, 오디오 재생 상태 | `dist/sound.js` |
| 로고, 파비콘, 공유 카드 | `dist/mark.svg`, `dist/favicon.svg`, `tools/card.mjs` |
| 원본 행성 및 우주 이미지, 초기 미리보기 | `dist/assets/`, `source/preview/` |

HTML과 CSS를 수정한 뒤에는 `node tools/page.mjs`로 `dist/index.html`을 다시 만듭니다. JS와 셰이더는 표에 적힌 경로에서 직접 수정합니다. 이미지와 폰트는 저장소에 포함되어 있습니다. 폰트 라이선스는 `dist/fonts/`에 있습니다.

## 단일 HTML 내보내기

```sh
node tools/standalone.mjs
```

생성된 `seungil-kim.html`은 브라우저로 직접 열 수 있습니다. 셰이더, 워커, 이미지와 폰트가 들어 있어 별도 서버가 필요 없습니다. 외부 링크를 방문할 때는 네트워크 연결이 필요합니다. 두 내보내기는 `tools/document.mjs`와 동일한 런타임 코드를 공유합니다.

## 조작과 확인

- 숫자 1~4와 좌우 방향키로 행성을 바꿉니다. 스페이스바를 길게 누르면 다음 행성으로 워프합니다.
- 더하기와 빼기 키로 확대와 축소를 하고 0으로 시점을 초기화합니다. Esc는 몰입 보기를 닫습니다.
- 몰입 보기에서는 일시 정지, 확대, 축소, 초기화 버튼을 쓸 수 있습니다. OS에서 동작 줄이기를 설정하면 정지 상태로 시작합니다.
- WebGL을 사용할 수 없으면 워커가 행성을 그립니다. 워커도 지원하지 않으면 정지 이미지를 표시합니다.

## 렌더링과 프레임

- WebGL은 드래그와 관성 회전 중 디스플레이 갱신에 맞춰 한 프레임에 한 번 그립니다. 자동 회전 중에는 초당 약 15회, 워커에서는 약 10회로 제한합니다. 정지 상태에서는 입력이나 화면 변경이 있을 때만 갱신합니다.
- 일반 환경에서 브라우저에 고성능 GPU를 요청합니다. 저메모리 또는 데이터 절약 환경에서는 저전력 설정을 사용합니다. GPU 선택은 브라우저와 운영체제에 달려 있습니다.
- 행성과 고리의 외곽을 감싸는 다각형으로 셰이더 실행 범위를 제한합니다. 몰입 보기에서는 확대로 화면 밖에 나간 부분을 추가로 제외합니다. 회전 중 프레임이 계속 늦어지면 내부 해상도를 일시적으로 최대 40% 낮추고, 회전이 잦아들면 원래 해상도로 복구합니다.

## 브라우저 검사

브라우저 검사는 선택 사항입니다. Chromium과 WebKit에서 화면 크기별 조작, 빠른 행성 전환, GPU 복구, 로딩 실패와 재시도, 데이터 절약 및 오프라인 실행을 확인합니다. 사운드 검사는 실제 출력 기기로 가는 신호를 음소거하고 스테레오 신호와 탭 전환 시 재생 상태를 확인합니다.

프레임 검사는 120Hz 화면과 240Hz 포인터 입력을 모의하여 드래그 중 그리기 요청 횟수와 손을 멈춘 뒤의 속도를 확인합니다. 실제 기기에서 표시되는 FPS는 해당 기기에서 별도로 측정해야 합니다.

```sh
npm install --no-save --package-lock=false playwright-core
npx playwright-core install chromium webkit
node tools/browser-check.mjs
```

## 사운드

소리는 방문자가 Sound를 누른 뒤 Web Audio로 합성합니다. 외부 음원 파일은 필요 없습니다. 탭을 숨기거나 사운드를 끄면 예약된 효과음과 잔향을 정리하고 오디오 처리를 중지합니다.

- `dist/sound.js`의 `worlds`에서 기본 주파수, 화음, 도착음, 링크 음계를 조정합니다. `partials`의 각 항목은 주파수 배율, 1/1000 단위 진폭, 좌우 위치 순서입니다.
- 행성이 바뀌면 두 화음을 0.8초간 교차시킵니다. `dist/scene.js`가 `orbit-jump`로 화면 교체와 전환 종료까지 남은 시간을 초 단위로 보냅니다. 워프 중 목적지가 바뀌어도 같은 시간 기준을 씁니다.
- 링크 위에 포인터나 키보드 초점이 120ms 머물면 짧은 음을 냅니다. 행성을 돌리면 회전 속도에 따라 바람 소리가 변하고, 확대하거나 몰입 보기에 들어가면 저음과 공간감이 커집니다.

## 이미지 재생성

저장소에 포함된 이미지로 바로 배포할 수 있습니다. 배경 크기별 파일만 다시 만들 때는 `cwebp`로 `bash tools/sky.sh`를 실행합니다. 로고나 공유 카드가 바뀌면 위의 Playwright Chromium으로 `bash tools/card.sh`를 실행합니다.

전체 이미지를 다시 생성하는 `bash tools/bake.sh`는 Linux에서 C++17, OpenMP, EGL/GLES2, libwebp, cwebp, Node.js, Playwright Chromium을 사용합니다. 임시 디렉터리에서 렌더링하고 정적 검사를 통과한 결과를 복사합니다.

## Cloudflare 배포

Cloudflare CLI `cf`의 로그인 계정에 Worker와 도메인 경로를 배포할 권한이 필요합니다. `cloudflare.config.ts`는 프록시된 루트 도메인의 `seungil.kim/*`만 `seungil-kim` Worker에 연결합니다. 이 주소를 다른 사이트로 보내던 Page Rule은 비활성 상태로 둡니다.

```sh
node tools/page.mjs && node tools/check.mjs
cf deploy dist --dry-run
cf deploy dist --message "seungil.kim $(git rev-parse --short HEAD)"
curl -I https://seungil.kim/
```
