# seungil.kim

[Seungil Kim의 개인 링크 페이지](https://seungil.kim/)입니다. Caelum, Ember, Pelagos, Vesper 네 행성을 돌려 보고 배경음을 켤 수 있습니다. 방문자가 사운드를 켜기 전에는 오디오 컨텍스트를 만들지 않습니다.

## 로컬 실행

Node.js 20 이상과 npm을 사용합니다. 저장소에는 배포에 필요한 이미지와 폰트가 들어 있습니다.

```sh
npm ci
npm run build
npm test
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

[로컬 페이지](http://127.0.0.1:8080/)를 엽니다. 정적 호스팅의 문서 루트는 `dist/`입니다. 빌드 도구와 테스트 의존성은 방문자에게 전송되지 않습니다.

단일 파일이 필요하면 `npm run standalone`을 실행합니다. 생성된 `seungil-kim.html`은 서버 없이 열 수 있습니다. HTML 안에 실행 코드, 셰이더, 워커, 텍스처, 글꼴과 라이선스가 들어갑니다. 외부 프로필로 이동할 때만 네트워크가 필요합니다.

## 조작

- 드래그로 회전하고 휠과 두 손가락으로 확대합니다. 링크 목록이 길어 페이지를 스크롤해야 하는 경우 휠로 문서를 이동합니다.
- 하단 버튼, 숫자 1~4, 좌우 화살표로 행성을 고릅니다. 행성 또는 스페이스바를 길게 누르면 다음 행성으로 워프합니다.
- 우측 상단에서 몰입 보기를 열 수 있습니다. `+`와 `-`로 확대율을 바꾸고 `0`으로 시점을 초기화합니다. `Esc`로 돌아옵니다.
- 행성 영역에서 `P`로 움직임을 멈추거나 다시 시작합니다. 운영체제의 동작 줄이기 설정을 따릅니다. 정지 중에도 직접 회전하거나 확대할 수 있습니다.
- Sound를 누르면 음악이 시작됩니다. 소리가 켜진 상태에서 포인터를 올리거나 키보드로 초점을 옮기면 음량을 조절할 수 있습니다. 터치 화면에서는 Sound를 길게 눌러 조절기를 다시 엽니다. 처음 음량은 70%입니다.

## 수정할 곳

| 내용 | 원본 |
| --- | --- |
| 프로필, 링크, 아이콘, 메타데이터 | [source/index.html](source/index.html) |
| 반응형 레이아웃, 색상, 모션, 터치 영역 | [source/style.css](source/style.css) |
| 화면 상태, 프레임 예약, 단축키 | [source/scene.js](source/scene.js) |
| 조작, 회전 관성, 행성 간 이동 | `source/scene/gestures.js`, `rotation.js`, `journey.js` |
| 행성 이름, 광원, 각도, 고리 여부 | [source/scene/worlds.js](source/scene/worlds.js) |
| 이미지 선택과 캐시, 렌더러 전환 | `source/scene/assets.js`, `renderer.js` |
| 화면 잘라내기, 해상도 조절, WebGL 호출 | `source/scene/projection.js`, `globe.js`, `gl.js` |
| 표면, 대기, 반사광, 고리, 그림자 | [source/planet.frag](source/planet.frag) |
| 별과 유성, 워프, 포인터 잔상 | `source/scene/stars.js`, `effects.js` |
| 워커 선택, 확대 전환, 프레임 전송 | `source/scene/worker-client.js`, `worker-layer.js` |
| 소프트웨어 투영, 텍스처 필터, 크기 제한 | [source/software.js](source/software.js), `source/software/{projection,sampling,limits}.js` |
| 소프트웨어 픽셀 처리 | [raster.cpp](source/software/raster.cpp), [kernel.js](source/software/kernel.js), [JS 참조 구현](source/software/raster.js) |
| 시계, 이메일 복사, 알림 | [source/interface.js](source/interface.js) |
| 재생 상태와 음량, 행성별 악보, 합성 | `source/sound.js`, `source/audio/score.js`, `source/audio/mix.js` |
| 로고, 파비콘, 공유 카드 | `dist/mark.svg`, `dist/favicon.svg`, `tools/card.mjs` |
| 행성 지도와 배경 생성 | `tools/cosmos.cpp`, `materials.sh`, `poster.mjs`, `surface.mjs` |

JS, CSS, HTML, 셰이더를 고친 뒤 `npm run build`로 배포 파일을 다시 만듭니다. `tools/build.mjs`가 ES 모듈을 ES2019 브라우저용 스크립트로 묶습니다. `tools/document.mjs`는 온라인과 오프라인 문서를 같은 소스에서 만듭니다. 폰트 라이선스는 `dist/fonts/`에 있습니다.

## 첫 화면과 검색 정보

`source/preload.js`는 HTML을 읽는 동안 화면에 맞는 배경 한 장을 먼저 요청합니다. 첫 요청과 창 크기 변경 시 모두 `source/scene/sky.js`를 사용합니다. 가로세로 비율이 0.54 이하인 휴대전화에서는 원본의 가로 66% 지점을 기준으로 양옆 여백을 잘라 960×1440으로 제공합니다. 2배율 이하이고 배경의 표시 높이가 1296 물리 픽셀 이하이면 864×1296을 사용하고, 몰입 모드에 들어가면 큰 배경을 유지합니다. 10비트 AVIF를 지원하지 않는 브라우저에서는 960×1440 WebP를 사용합니다. 데이터 절약 모드와 2G 연결에서는 작은 배경만 요청합니다. 오프라인 파일은 이 네트워크용 코드를 포함하지 않습니다.

첫 행성의 미리보기는 HTML에, 나머지 세 장은 캐시되는 `scene.js`에 담습니다. 전환 중 연결이 끊겨도 미리보기를 표시할 수 있습니다. 하단 버튼은 화면 밀도에 따라 88px 또는 160px 이미지를 사용합니다. 두 크기 모두 같은 셰이더와 품질 설정으로 렌더링합니다.

프로필이나 링크를 바꾸면 `source/index.html`의 화면 문구와 `ProfilePage` 구조화 데이터를 함께 수정합니다. `npm test`는 이름, 직함, 프로필 링크, 대표 URL과 `dist/sitemap.xml`의 일치를 검사합니다. `dist/robots.txt`에는 사이트맵 위치만 명시합니다.

## 렌더링

첫 화면은 작은 인라인 미리보기를 사용합니다. 자바스크립트가 꺼져 있으면 커버 이미지와 일반 링크를 제공합니다. 실행 중에는 다음과 같이 동작합니다.

1. WebGL에서 행성과 고리의 바깥쪽을 감싸는 다각형을 그립니다. 확대 시 화면 밖에 있는 부분을 잘라내고, 워프처럼 행성이 작아지는 동안에는 전체 윤곽을 유지합니다. 포인터가 움직일 수 있는 범위까지 포함해 버퍼 크기를 계산합니다. 경계 픽셀은 원판이 덮는 면적에 따라 혼합합니다.
2. 표면은 1024×512, 2048×1024, 4096×2048 중에서 고릅니다. 화면상의 반지름, 픽셀 밀도, 최대 텍스처 크기와 메모리를 반영합니다. 데이터 절약 모드와 2G 연결에서는 첫 조작까지 큰 다운로드를 미룹니다. 고화질 이미지가 실패하면 사용 중인 지도를 유지하거나 작은 지도를 시도합니다.
3. 별은 GPU에 한 번 올려 둔 정점 버퍼를 한 번의 `drawArrays`로 그립니다. 메모리가 작거나 WebGL을 사용할 수 없으면 별을 한 장에 그리고 위치만 바꿉니다.
4. 드래그 중에는 화면 갱신에 맞춰 한 프레임에 한 번 제출합니다. 자동 회전의 목표는 초당 15회입니다. 느린 프레임이 이어지면 조작과 자동 회전의 해상도를 각각 조절합니다. 정지 화면은 기기 한도 안에서 원래 해상도로 복원합니다. 숨긴 문서에서는 프레임을 예약하지 않습니다.
5. GPU 기본 예산은 720만 픽셀, 저메모리 예산은 270만 픽셀입니다. 텍스처와 브라우저 합성 메모리는 별도입니다. 일반 환경에서는 고성능 GPU를 요청하며 최종 선택은 브라우저와 운영체제가 합니다.
6. 브라우저가 WebGL의 성능 저하를 예고하거나 초기화 실패 또는 컨텍스트 손실이 발생하면 워커가 표면과 조명을 계산합니다. 표시 반지름이 192 물리 픽셀 이하일 때는 작은 커버를 먼저 쓰고, 확대할 때는 원본이 준비된 후 교체합니다. 고리와 대기는 커버를 사용합니다. 한 번에 한 프레임만 요청하며 픽셀 버퍼를 재사용합니다. 드래그 중 SIMD 경로는 화면 갱신에 맞추고 JS 경로는 초당 60회, 저메모리 환경은 30회를 상한으로 둡니다. 자동 회전은 초당 10회를 목표로 합니다. 워커도 사용할 수 없으면 커버와 링크를 유지합니다.

### GPU와 C++의 역할

- **WebGL**은 JS가 카메라와 입력을 갱신하고 GPU가 GLSL로 표면과 대기를 그립니다. 행성 번호를 컴파일할 때 상수로 넣어 다른 행성의 재질 계산을 제거할 수 있게 합니다. 워프 중 다음 행성의 셰이더를 준비하고, 사용한 프로그램은 컨텍스트당 최대 4개까지 보관합니다. 이 경로에서는 온라인 페이지가 워커나 Wasm 코드를 다운로드하지 않습니다.
- **WebGL을 쓸 수 없는 경우** 전용 워커가 투영과 조명을 미리 계산합니다. C++에서 컴파일한 WebAssembly SIMD가 텍스처 축소와 프레임당 픽셀 연산을 4개씩 처리합니다. 모듈은 `dist/software.js`에 포함되며 별도의 요청이나 공유 메모리가 필요 없습니다. 실행이 차단되거나 메모리 할당이 실패하면 JS로 전환합니다. 실행 중 오류가 나도 같은 프레임을 JS로 다시 그립니다.
- **확대** 시 기본 원판은 최대 600px, 저메모리에서는 416px입니다. SIMD를 쓸 수 있고 저메모리 모드가 아닐 때, 확대 목표가 1.05배를 넘고 목표 반지름이 620px 이상이면 별도 워커가 2048×1024 지도와 896px 원판을 준비합니다. 기본 화면은 그동안 계속 움직입니다. 전환 후에는 한 워커만 프레임을 처리합니다. 확대를 풀거나 이미지 로드가 실패하거나 프레임 응답이 연속 4번 16.7ms를 넘으면 기본 워커로 돌아갑니다.
- **빌드용 C++**인 `tools/cosmos.cpp`는 배포용 이미지를 만드는 별도 프로그램입니다. 방문자에게는 생성한 이미지가 전달됩니다.

### SIMD 모듈 다시 빌드하기

일반 빌드는 저장소의 `source/software/raster.wasm`을 사용합니다. `raster.cpp`나 컴파일 옵션을 수정했다면 Wasm SIMD를 지원하는 clang++와 wasm-ld로 모듈을 갱신하고 원본과 함께 커밋합니다. 아래 명령은 wasi-sdk 35.0에서 확인했습니다. `WASM_CXX`에 컴파일러 경로를 직접 지정할 수도 있습니다.

```sh
WASI_SDK_PATH=/path/to/wasi-sdk npm run build:wasm
npm test
```

`tools/wasm.mjs`는 C++ 소스와 컴파일 옵션의 SHA-256을 모듈에 기록합니다. 빌드는 이 값과 내보내기 목록을 검사합니다. 외부 런타임 의존성은 없으며 Wasm 선형 메모리 상한은 인스턴스당 24MiB입니다.

## 사운드

Web Audio로 합성합니다. 행성별 기음, 음계, 선율, 다른 베이스음으로 넘어가는 시점은 `score.js`에서 정합니다. 음표는 시작 시각(초), 음 인덱스, 세기 순서입니다. 짧은 제어 신호를 오디오 시계에 맞춰 반복하고, 화음 전환에는 0.8초 동안 두 소리를 교차시킵니다.

`orbit-jump`가 화면 전환 시점을 전달합니다. `orbit-motion`은 회전 속도와 방향, 확대율, 몰입 상태에 따라 바람과 공간감을 바꿉니다. 탭을 숨기거나 소리를 끄면 예약된 음과 잔향을 정리하고 처리를 중단합니다.

## 검사와 성능 비교

```sh
npx playwright-core install chromium webkit firefox
npm run test:all
```

| 명령 | 확인하는 내용 |
| --- | --- |
| `npm test` | 배포 파일 동기화, 링크, 이미지 크기, 초기 용량, 회전과 전환, 무작위 투영 6,000건, SIMD와 JS의 색상 일치, 워커 오류 복구, 음표 경계 |
| `npm run test:browser` | 사운드와 입력, 터치, GPU 손실과 복구, 저속 연결, 이미지 실패, 스크립트 비활성화, 오프라인 실행, 120Hz 프레임과 240Hz 입력 모의 실험 |
| `npm run test:audio` | 스피커 출력 없이 44.1kHz와 48kHz 합성, 피크, 스테레오, 빠른 전환, 지원되는 엔진의 시간별 음량과 정지 |
| `npm run test:edges` | 각 셰이더를 가로·세로 3배로 그린 기준 화면과 비교한 윤곽선 RGBA 오차 |
| `npm run test:layout` | 48개 화면 크기, 글자 크기 100·150·200%, 일반·몰입 보기에서 잘림, 겹침, 클릭 위치 |
| `npm run bench` | 대기, 드래그, 관성 종료, 정지 확대, 확대 후 드래그에서 그리기 횟수와 간격, 프레임 콜백 비용, 내부 해상도 |
| `npm run bench:worker` | 워커의 첫 투영 및 프레임 왕복 시간, 실제 SIMD 사용 여부 |

아래 예시는 기존 커밋의 배포 산출물과 현재 빌드를 같은 벤치마크로 비교합니다. 이전 셰이더에도 현재와 같은 지도를 넣어 테두리 오차를 계산합니다.

```sh
baseline="$(mktemp -d)"
git archive e0554d7 dist | tar -x -C "$baseline"
export ENGINES=chromium,webkit,firefox
RUNS=3 node tools/bench.mjs "$baseline/dist" dist > "$baseline/frames.jsonl"
node tools/edge-check.mjs "$baseline/dist/planet.frag"
NO_GL=1 node tools/bench.mjs "$baseline/dist" dist
GPU_TIMER=1 node tools/bench.mjs "$baseline/dist" dist
RUNS=4 SAMPLES=100 node tools/worker-bench.mjs "$baseline/dist" dist
SIZES=896 RUNS=3 node tools/worker-bench.mjs dist
```

Apple Silicon에서는 `ENGINES=metal`로 전체 Chromium의 ANGLE Metal 경로도 실행할 수 있습니다. 설치된 Google Chrome에서 확인하려면 `ENGINES=chrome`을 사용합니다. 결과의 `gpu` 필드에서 실제 경로를 확인합니다. 같은 기기에서 다른 무거운 작업을 멈추고 두 버전을 여러 번 측정합니다. 실행 순서는 회차마다 반대로 바뀝니다. 제출 횟수와 브라우저의 실제 화면 표시 횟수는 다를 수 있습니다. 모바일 크기의 창은 실기기 검사를 보완합니다.

`GPU_TIMER=1`은 `EXT_disjoint_timer_query`를 지원하는 환경에서 행성 그리기 명령의 GPU 실행 시간과 표본 수를 `gpuTime`에 기록합니다. 이 옵션은 타이머 조회 자체가 프레임 간격에 영향을 줄 수 있어 일반 측정과 분리합니다. 정지 확대는 `zoom`, 확대 후 자동 회전은 `zoomIdle`, 확대 후 직접 회전은 `zoomDrag`입니다.

워커 측정은 첫 번째 빌드에서 읽은 같은 지도를 모든 워커에 전달합니다. 600px와 416px에서 각 행성을 20번 예열한 뒤 프레임 제한 없이 한 장씩 순차적으로 요청합니다. 시스템 부하의 영향을 줄이기 위해 각 프레임마다 빌드 순서를 뒤집습니다. `meanMs`에는 워커로의 전송과 결과 반환이 포함됩니다. 지도 디코딩, 첫 투영과 화면 합성은 제외합니다. `projectionMs`는 첫 투영과 첫 프레임의 왕복 시간입니다. 896px는 새 버전에서만 지원합니다.

## 이미지 재생성

전체 재생성에는 C++17 컴파일러, libwebp 헤더와 라이브러리, `cwebp`, libsvtav1 인코더를 지원하는 FFmpeg, npm 의존성과 Playwright Chromium이 필요합니다. macOS Homebrew에서는 `brew install webp ffmpeg`로 준비할 수 있습니다. 라이브러리 경로가 다르면 `WEBP_PREFIX`를 지정합니다.

```sh
bash tools/bake.sh
```

임시 폴더에 RGBA 원본을 PAM으로 저장하고 각 해상도로 한 번씩 인코딩합니다. 원본에만 임시 공간 약 148MiB가 필요합니다. 독립적인 행은 최대 16개 스레드로 계산하고 동시에 최대 4개의 인코더를 실행합니다. 빌드 호스트의 자원이 제한적이면 `ORBIT_JOBS=1 bash tools/bake.sh`로 계산 스레드와 동시 인코더 수를 줄입니다. 각 인코더 자체의 멀티스레딩은 유지됩니다.

`tools/poster.mjs`는 사이트와 같은 셰이더와 행성 설정으로 커버, 축소판과 미리보기를 그립니다. 공유 카드와 정적 검사를 마친 결과만 복사합니다. 공유 카드만 바꾸려면 `bash tools/card.sh`를 실행합니다.

## 배포

`dist/_headers`는 HTML을 다시 확인하고 버전이 붙은 정적 리소스는 1년, 고정 주소로 공유하는 카드 이미지는 일주일간 캐시하도록 설정합니다. 실행 코드, 폰트, 텍스처와 셰이더 URL에는 파일 내용으로 만든 버전이 붙습니다. 이미지나 폰트를 바꾼 뒤에도 빌드를 실행해 참조를 갱신합니다.

Cloudflare CLI `cf`가 로그인된 환경에서 배포합니다. `cloudflare.config.ts`는 `seungil.kim/*` 경로를 `seungil-kim` Worker에 연결합니다. 예전 리다이렉트 Page Rule은 비활성 상태로 유지합니다.

```sh
npm run build && npm run test:all
cf deploy dist --dry-run
cf workers triggers deploy --prebuilt --dry-run
cf deploy dist --message "seungil.kim $(git rev-parse --short HEAD)"
npm run verify:live
```
