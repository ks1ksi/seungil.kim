# seungil.kim

[Seungil Kim의 링크 페이지](https://seungil.kim/)입니다. 고양이 치즈를 누르면 숨은 게임 Cheese Rush가 열립니다.

- **치즈:** 쓰다듬으면 골골거리고, 노란 배경을 누르면 참치·고등어·츄르를 먹습니다. 만지면 소리도 냅니다. 오른쪽 위 스피커로 소리를 끄거나 다시 켭니다.
- **음량:** 홈과 게임이 함께 씁니다. 스피커에 마우스를 올리거나 스피커를 터치하면 조절 막대가 나옵니다. 키보드는 스피커에서 Tab으로 막대로 가서 방향키로 조절하고 Esc로 닫습니다.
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

일부만 확인할 때 씁니다.

| 명령 | 확인하는 것 |
| --- | --- |
| `npm run test:volume` | 음량 조작, 노래가 바뀔 때의 끊김과 클리핑. 음색은 직접 들어 봐야 합니다. |
| `npm run test:gpu` | WebGL 배경·사물 합성과 2D 복구 |
| `npm run test:live` | 실시간 치즈, 재진입, 컨텍스트 손실 |
| `npm run bench` | 같은 32초 코스의 프레임 간격과 처리 시간. 120fps 기준은 `-- --hz=120`을 붙입니다. |

벤치마크는 같은 점수와 해상도의 결과끼리 비교합니다. 게임 시간만 고정하고 GPU 작업 시간은 빠지므로, 실제 120Hz 출력은 해당 기기에서 확인합니다.

### 알아 둘 동작

- 물리 계산은 초당 120틱이고, 그리기는 화면 갱신에 맞춥니다.
- WebGL 2가 없거나 중단되거나 계속 느리면 배경과 사물을 Canvas 2D로 그립니다. 실시간 치즈를 못 쓰면 미리 구운 그림을 씁니다.
- 음소거 상태이거나 Web Audio가 없으면 음원을 미리 받지 않습니다.
- 승리 음악은 보스 구간보다 커서 재생할 때만 약 3dB 낮춥니다(`src/song.mjs`).

### 배포

`dist/`까지 커밋해 `master`에 푸시하면 Cloudflare가 자동으로 배포합니다. 배포 후 `npm run verify:live`로 공개된 사이트를 확인합니다.

## 라이선스

치즈 목소리는 [Joseph SARDIN이 녹음한 Elix의 울음 네 가지](https://bigsoundbank.com/small-mewing-of-a-cat-s0098.html), 츄르 소리는 [Valerie-Vivegnis의 고양이가 습식 사료를 먹는 녹음](https://freesound.org/people/Valerie-Vivegnis/sounds/865417/)을 사용합니다. 두 녹음과 나머지 [BigSoundBank](https://bigsoundbank.com/) 및 [OpenGameArt](https://opengameart.org/) 효과음은 CC0입니다.

글꼴은 모두 SIL OFL 1.1입니다. [링크 페이지](src/home/fonts.LICENSE.txt), [게임](src/toon/letters.LICENSE.txt)
