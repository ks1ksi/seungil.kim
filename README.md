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
| 시계, 이메일 복사, 사운드 | `dist/interface.js` |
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

브라우저 검사는 선택 사항입니다. Chromium과 WebKit에서 화면 크기별 조작, 빠른 행성 전환, GPU 복구, 로딩 실패와 재시도, 데이터 절약 및 오프라인 실행을 확인합니다.

```sh
npm install --no-save --package-lock=false playwright-core
npx playwright-core install chromium webkit
node tools/browser-check.mjs
```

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
