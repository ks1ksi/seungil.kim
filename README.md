# seungil.kim

[Seungil Kim의 링크 페이지](https://seungil.kim/)입니다. 고양이 치즈를 누르면 숨은 게임 Cheese Rush가 열립니다.

- **치즈:** 쓰다듬으면 골골거리고, 노란 배경을 누르면 참치·고등어·츄르를 먹습니다. 만지면 소리도 냅니다. 오른쪽 위 스피커로 소리를 끄거나 다시 켭니다.
- **음량**은 홈과 게임에서 함께 사용합니다. 첫 안내 말풍선을 누르거나 스피커 위에 마우스를 올리면 0~100% 조절 막대가 나옵니다. 터치로 스피커를 누르면 음소거를 전환하면서 막대가 열립니다. 키보드는 스피커에서 Tab으로 막대로 이동하고 방향키로 조절합니다. Esc로 닫습니다.
- **게임:** 탭이나 Space로 점프하고, 공중에서 한 번 더 뜁니다. 주소 끝에 `#cheese`를 붙이면 바로 열립니다.

## 실행

Node.js 20 이상이 필요합니다.

```sh
npm ci
npm run build
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

## 구조

| 위치 | 내용 |
| --- | --- |
| `src/home/`, `src/page.html` | 링크 페이지와 메타데이터 |
| `src/live/` | 치즈를 GPU로 그리는 셰이더. 느린 기기에서는 미리 구운 그림을 씁니다. |
| `src/volume.mjs`, `src/volume.css`, `src/mute.mjs` | 홈과 게임에서 공유하는 음량 조절과 저장 |
| `src/output.mjs`, `src/voice.mjs`, `src/sound.mjs`, `src/song.mjs` | 최종 출력, 치즈 목소리, 게임 효과음과 녹음된 배경 음악의 전환 |
| `src/*.mjs`, `src/toon/` | 게임과 장면 연출 |
| `src/toon/batch.mjs` | WebGL 2 배경·건물·아이템 합성, 텍스처 수명 관리 |
| `static/` | 그림, 노래, 아이콘 |
| `tools/toon/` | 3D 모델과 그림 굽는 도구 |
| `tools/cheese/` | 예전 도트 치즈 도감(`npm run studio`). 사이트에는 들어가지 않습니다. |
| `orbit/` | [이전 행성 버전](orbit/README.md) |

## 고칠 때

- **링크:** `src/home/home.html`과 `src/page.html`의 `sameAs`를 함께 고칩니다.
- **글꼴:** 필요한 글자만 들어 있습니다. 새 글자를 쓰면 `tools/toon/font-home.py`(링크 페이지)나 `tools/toon/font.py`(게임)로 다시 만듭니다.
- **치즈 모델:** `tools/toon/model.html`과 `src/live/`를 함께 고치고 그림을 다시 굽습니다.
- **게임 난이도:** `npm run balance`로 확인합니다.

```sh
pip install pillow imagequant
node tools/toon/home.mjs     # 링크 페이지 치즈
node tools/toon/treats.mjs   # 먹이
node tools/toon/bake.mjs plaid flower props cut-plaid cut-flower   # 게임
python3 tools/toon/pack.py   # 압축
python3 tools/cat.py <폴더>      # 고양이 소리와 재생 구간(src/meows.json). 원본 주소는 파일 첫머리에 있습니다.
python3 tools/song.py song.wav   # 노래. MP3로 바꾸는 명령은 파일 첫머리에 있습니다.
```

## 테스트와 배포

```sh
npx playwright-core install chromium webkit firefox
npm run build && npm run test:all
```

### 소리 확인

같은 파일에서 보스 구간은 −17.1 LUFS, 승리 구간은 −11.7 LUFS로 측정됐습니다. 승리 음악만 재생할 때 약 3dB 낮춰 구간 차이를 2.4 LU 정도로 줄였습니다. 원본 파일과 효과음의 크기는 그대로입니다.

음량 100%는 기존 믹스의 크기입니다. 0%에서 다시 켜면 직전 음량을 복원합니다. 저장이 차단돼도 새로고침하기 전에는 설정을 유지합니다. 홈과 게임은 치즈 목소리 파일을 한 번만 받아 나눠 씁니다. 음소거 상태이거나 Web Audio를 지원하지 않으면 음원을 미리 받지 않습니다. 소리가 켜져 있으면 홈과 게임에 처음 들어갈 때 각각 탭 세션당 한 번만 안내합니다. 첫 화면이나 게임 주소를 직접 열고 Tab으로 이동할 때는 재생하지 않습니다.

`npm run test:volume`은 빌드한 페이지에서 터치, 마우스, 키보드, 재진입과 일시정지를 확인합니다. 이어서 저장소의 기존 음원을 세 브라우저에서 44.1kHz와 48kHz로 디코딩해 장면 전환 전후의 무음, 클리핑, 원본 대비 추가된 샘플 불연속을 계산합니다. 악절은 반 마디 단위로 바뀌며 앞뒤 녹음의 음량을 18ms 동안 교차시킵니다. 파형 검사는 스피커나 이어폰으로 듣는 음색 평가를 대신할 수 없습니다.

### 렌더링과 성능 측정

물리 계산은 초당 120틱입니다. 주행 중에는 브라우저가 전달하는 화면 갱신 시각에 맞춰 그립니다. 120fps를 유지하려면 프레임당 약 8.33ms 안에 그림을 준비하고 출력해야 합니다.

- `Scene`은 기존 Canvas 2D로 먼저 그립니다. 사용 가능한 WebGL 2 환경에서 필요한 그림과 프로그램이 준비되면 다음 프레임부터 배경과 사물을 순서대로 묶어 그립니다. 글자와 앞쪽 효과는 투명한 2D 레이어에 남깁니다.
- 필살기 그림은 달리는 치즈 뒤에 놓여야 하므로, 화면에 보이는 2D 레이어와 분리합니다. `Street.panel()`은 그림과 제목이 차지하는 높이만 확보하고, 연출이 끝나면 캔버스와 텍스처를 해제합니다.
- 실시간 치즈는 배경과 같은 WebGL 컨텍스트에서 기존 2배 크기 셰이더를 사용합니다. 한 번 그린 치즈를 잔상에도 씁니다. 실시간 모델을 지원하지 않는 기기에서는 원본 스프라이트를 사용할 수 있습니다. 모델 성능 측정에서 한 장에 200ms를 초과해 측정을 중단한 경우 추가 GPU 컨텍스트를 열지 않습니다.
- 화면 크기가 바뀌거나 게임이 닫히면 합성용 텍스처를 해제합니다. WebGL이 중단되거나 합성이 계속 느리면 같은 크기의 Canvas 2D로 복구한 뒤 기존 자동 조정 기준을 적용합니다.
- `npm run test:gpu`는 Chromium 소프트웨어 WebGL로 실제 셰이더를 실행합니다. 색상 차이, 그리기 횟수, 텍스처 재사용·해제, 크기 변경과 2D 복구를 확인합니다. `npm run test:live`는 실시간 치즈와 재진입, 컨텍스트 손실을 검사합니다.

`npm run bench`는 로컬 빌드의 `#cheese`에서 같은 32초 코스를 데스크톱과 모바일 크기로 재생합니다. 기본은 프레임당 게임 시간 1/60초로 1,920장을 그리며, `npm run bench -- --hz=120`은 1/120초로 3,840장을 그립니다. 실제 소요 시간과 브라우저 프레임 간격, 콜백 처리 시간, 합성 방식, 캔버스 크기를 출력합니다. 게임 시간만 고정하므로 60Hz 화면에서도 3,840장을 검사할 수 있습니다. 실제 120Hz 출력은 해당 기기에서 별도로 확인하세요.

같은 점수와 해상도의 결과끼리 비교합니다. 프레임 간격과 콜백 시간은 중앙값, 95번째·99번째 백분위수, 최댓값 순서입니다. 콜백 시간에는 브라우저가 나중에 실행하는 GPU 작업이 빠집니다.

`dist/`까지 커밋해 `master`에 푸시하면 Cloudflare가 자동으로 배포합니다. 배포 후 `npm run verify:live`로 공개된 사이트를 확인합니다.

## 라이선스

치즈 목소리는 [Joseph SARDIN이 녹음한 Elix의 울음 네 가지](https://bigsoundbank.com/small-mewing-of-a-cat-s0098.html), 츄르 소리는 [Valerie-Vivegnis의 고양이가 습식 사료를 먹는 녹음](https://freesound.org/people/Valerie-Vivegnis/sounds/865417/)을 사용합니다. 두 녹음과 나머지 [BigSoundBank](https://bigsoundbank.com/) 및 [OpenGameArt](https://opengameart.org/) 효과음은 CC0입니다.

글꼴은 모두 SIL OFL 1.1입니다. [링크 페이지](src/home/fonts.LICENSE.txt), [게임](src/toon/letters.LICENSE.txt)
