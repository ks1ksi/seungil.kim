# seungil.kim

[Seungil Kim의 링크 페이지](https://seungil.kim/)입니다. 고양이 치즈를 누르면 숨은 게임 Cheese Rush가 열립니다.

- **치즈:** 쓰다듬으면 골골거리고, 노란 배경을 누르면 참치·고등어·츄르를 먹습니다. 만지면 소리도 냅니다. 오른쪽 위 스피커로 끕니다.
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
| `src/*.mjs`, `src/toon/` | 게임 |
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

`dist/`까지 커밋해 `master`에 푸시하면 Cloudflare가 자동으로 배포합니다. 배포 후 `npm run verify:live`로 공개된 사이트를 확인합니다.

## 라이선스

치즈 목소리는 [Joseph SARDIN이 녹음한 Elix의 울음 네 가지](https://bigsoundbank.com/small-mewing-of-a-cat-s0098.html), 츄르 소리는 [Valerie-Vivegnis의 고양이가 습식 사료를 먹는 녹음](https://freesound.org/people/Valerie-Vivegnis/sounds/865417/)을 사용합니다. 두 녹음과 나머지 [BigSoundBank](https://bigsoundbank.com/) 및 [OpenGameArt](https://opengameart.org/) 효과음은 CC0입니다.

글꼴은 모두 SIL OFL 1.1입니다. [링크 페이지](src/home/fonts.LICENSE.txt), [게임](src/toon/letters.LICENSE.txt)
