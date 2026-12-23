# seungil.kim

[Seungil Kim의 링크 페이지](https://seungil.kim/)입니다. 링크 여섯 개가 같은 크기로 각자의 색을 띠고, 이름 옆에 실제 주소를 보여줍니다. JavaScript를 꺼도 모두 열 수 있습니다.

첫 번째 링크 위에 고양이 치즈가 앉아 있습니다. 꼬리를 흔들고 눈을 깜빡이며, 마우스가 있는 화면에서는 포인터를 바라봅니다.

| 하는 일 | 치즈의 반응 |
| --- | --- |
| 머리와 몸을 문지르기 | 눈을 감고 골골거리며 하트를 띄웁니다. |
| 노란 배경 누르기 | 간식을 던집니다. 앞발을 들어 받아먹고, 여섯 개를 먹으면 배불러서 잠듭니다. |
| 꼬리 건드리기 | 깜짝 놀라 꼬리를 휙휙 흔듭니다. 꼬리가 링크 위에 있어도 링크는 그대로 눌립니다. |
| 24초 동안 그대로 두기 | 하품하고 잠듭니다. 움직이면 깜짝 놀라 깹니다. |
| 누르기 | 숨은 게임이 열립니다. |

동작 줄이기를 켜면 저절로 움직이지 않고, 직접 건드릴 때만 표정이 바뀝니다.

## 숨은 게임

치즈를 누르면 치즈에서 밤이 번져 나오고 서울 옥상을 달리는 게임 Cheese Rush가 열립니다. 왼쪽 위 버튼이나 브라우저의 뒤로 가기, 시작 화면에서 누르는 Esc로 링크 페이지에 돌아옵니다. `#cheese`를 주소 끝에 붙이면 게임이 바로 열립니다.

게임 파일은 치즈에 손이나 포인터를 올릴 때 처음 내려받습니다. 치즈는 3D 모델을 미리 그려 둔 그림이고, 하늘과 건물은 브라우저가 직접 그립니다. 소리를 켜면 배경 노래를 내려받아 재생하고 효과음은 Web Audio로 합성합니다. 게임 안에는 링크가 없습니다.

## 게임 조작

| 입력 | 동작 |
| --- | --- |
| 탭, 클릭, Space, ↑, W | 시작과 점프. 공중에서 한 번 더 뛰어 넓은 틈을 건넙니다. |
| C, 목도리 버튼, 시작 화면의 치즈 | 빨간 체크와 노란 꽃무늬 목도리를 바꿉니다. |
| P, 일시정지 버튼 | 게임을 멈추거나 이어서 달립니다. 시작 화면에서는 배경 움직임을 조절하고, 게임이 끝난 화면에서는 동작하지 않습니다. |
| R, Esc | R은 새 게임을 시작합니다. Esc는 시작 화면으로 돌아가고, 시작 화면에서 한 번 더 누르면 링크 페이지로 나갑니다. |
| 스피커 버튼 | 음악과 효과음을 켜고 끕니다. |

빨간 차단봉은 점프로 넘고 파란 발판은 그대로 밟습니다. 출발 속도는 초당 139픽셀이고, 약 30초 안에 최고 속도인 초당 299픽셀에 가까워집니다. 그 뒤로는 속도 대신 코스가 어려워집니다. 옥상 간격이 점프 한계에 가깝게 벌어지고 연속 차단봉, 좁은 간판 징검다리, 연속 2단 점프 구간이 자주 나옵니다.

별 하나당 1점을 얻고 화면 아래 별 게이지가 한 칸씩 찹니다. 열 칸이 모두 차면 4초 동안 별이 두 겹으로 바뀌고 하나당 2점씩 얻습니다. 게이지가 0.4초마다 한 칸씩 꺼지면 다시 채울 수 있습니다. 황금 물고기는 3점을 주고 츄르는 4.5초간 별을 끌어당깁니다. 물고기와 두 겹 별은 게이지를 채우지 않습니다.

옥상 끝에서 0.08초 안에 뛰면 PERFECT로 1점을 더 얻습니다. 별과 간식, PERFECT가 이어지면 콤보가 쌓이고, 별을 하나라도 지나치면 0으로 돌아갑니다. 갈림길 아래쪽의 별은 놓쳐도 콤보가 끊기지 않습니다.

열 칸이 차면 치즈가 별똥별 냥펀치를 날립니다. 컷인은 하늘 부분만 덮고 달리기는 멈추지 않습니다. 약 13초부터 생선 도둑 비둘기가 나타나며, 체력은 30입니다. 별이나 PERFECT 하나가 1씩, 냥펀치가 8을 깎습니다. 18초 안에 이기면 15점을 얻고 다시 나타날 때마다 체력과 상금이 늘어납니다. 놓치면 비둘기가 도망갈 뿐 게임은 계속됩니다.

처음 온 사람에게는 달리기 시작할 때 조작 안내를 5초 동안 보여줍니다. 2단 점프를 한 번 하거나 세 판을 하면 더 나오지 않습니다.

이 수치는 `npm run balance`로 정했습니다. 점프 타이밍이 흔들리는 가상의 플레이어를 초보, 보통, 고수로 나눠 1,000판씩 돌립니다. 보통 실력에서 첫 냥펀치는 약 7초, 그 뒤로는 약 9초마다 나오고 비둘기를 만난 판의 약 42%에서 이깁니다. 실제 사람을 측정한 값은 아닙니다.

떨어지거나 차단봉에 부딪히면 점수가 고정됩니다. 연타로 다시 시작되는 일을 막기 위해 처음 0.3초 동안은 재시작 탭을 무시합니다.

브라우저 저장 공간이 허용되면 최고 점수와 선택한 목도리, 조작 안내를 봤는지만 이 기기에 저장합니다. 탭을 벗어나면 게임이 일시정지됩니다.

## 로컬 실행

Node.js 20 이상과 npm을 사용합니다.

```sh
npm ci
npm run build
npm test
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

`npm run standalone`은 서버 없이 열 수 있는 `seungil-kim.html`을 만듭니다. 브라우저에 따라 로컬 파일에서 기록 저장이 제한될 수 있습니다.

## 변경과 검증

- `src/home/`이 링크 페이지입니다. `home.html`에 이름과 링크, `home.css`에 색과 배치, `home.mjs`에 치즈의 움직임과 게임을 여닫는 코드가 있습니다. `src/page.html`에는 프로필 정보와 메타데이터가 있습니다.
- 링크를 바꿀 때는 `src/home/home.html`과 `src/page.html`의 JSON-LD `sameAs`를 함께 고칩니다. 서로 다르면 `npm test`가 실패합니다.
- `src/game.mjs`가 게임의 HTML(`src/body.html`)과 CSS(`src/style.css`), 코드를 `cheese-rush.js` 하나로 묶는 시작점입니다.
- `src/course.mjs`는 14가지 구간을 거리에 따라 섞고 점프 궤적과 속도에 따라 옥상 간격을 계산합니다. `src/run.mjs`와 `src/cadence.mjs`는 초당 120회 물리 연산을 화면 주사율과 분리하고, 90Hz나 144Hz처럼 딱 맞지 않는 화면에서는 두 계산 사이의 위치를 그립니다.
- 치즈는 방문자의 GPU가 실시간으로 그립니다. `src/live/cat.frag`가 `model.html`의 3D 모델을 빠르게 고친 셰이더, `src/live/rig.mjs`가 뼈대와 자세, `src/live/live.mjs`가 그리는 순서입니다. 광선이 스치지 않는 부위는 계산하지 않고, 색이 평평한 곳은 절반 크기에서 한 번만 계산하며, 가만히 앉아 있을 때는 꼬리 부분만 다시 그립니다. 링크 페이지의 움직임은 `src/home/alive.mjs`, 게임의 움직임은 `src/toon/runner.mjs`에 있고 `cheese-live.js` 하나로 묶습니다.
- WebGL 2가 없거나, GPU 흉내만 내거나, 한 장 그리는 시간이 길거나(링크 페이지 20ms, 게임 6ms), 프레임이 계속 밀리면 미리 구운 그림으로 바꿉니다. 그림은 그때만 내려받습니다.
- 모델을 고칠 때는 `model.html`과 `src/live/`를 함께 고치고 그림도 다시 굽습니다. `npm run test:live`가 두 결과의 차이를 검사합니다.
- `src/main.mjs`는 화면 전환과 입력, `src/web.mjs`는 브라우저 저장을 맡습니다.
- `src/toon/scene.mjs`가 하늘과 건물, 발판, 치즈와 컷인을 합성합니다. `src/toon/city.mjs`는 서울 배경과 옥상을, `src/toon/ink.mjs`는 외곽선과 망점, 글자를, `src/toon/flights.mjs`는 게이지까지 날아가는 별을 그립니다. `src/sound.mjs`가 소리를 맡습니다. 화면이 계속 끊기면 캔버스 해상도를 두 단계까지 낮춥니다.
- 게임의 치즈와 비둘기 그림, 노래는 `static/assets/`에 있고 게임을 열 때 내려받습니다. 노래는 소리를 켤 때만 받습니다. 그림을 받지 못하면 `cheese-rush.js`에 든 작은 치즈로 게임이 계속됩니다.
- `tools/toon/model.html`이 3D 모델이고 `node tools/toon/bake.mjs plaid flower props cut-plaid cut-flower inline`이 Chromium으로 그림을 굽습니다. 원본은 `tools/toon/raw/`에 생기고 `python3 tools/toon/pack.py`가 256색 무손실 WebP로 묶습니다. 이 그림체는 사진용 손실 압축보다 이쪽이 더 작고 선명합니다. `inline`을 구운 뒤에는 `tools/toon/first.py`로 `cheese-rush.js`에 넣을 크기로 줄입니다. 게임 글꼴은 `tools/toon/font.py`로 필요한 글자만 남긴 Black Han Sans(SIL OFL 1.1, `src/toon/letters.LICENSE.txt`)입니다.
- `node tools/toon/home.mjs`가 링크 페이지의 앉은 치즈와 꼬리, 표정, 고개 방향을 굽습니다(약 3분). 뒤에 `moves`나 `looks`를 붙이면 그 부분만 굽습니다. `node tools/toon/brand.mjs`는 같은 치즈로 탭 아이콘과 홈 화면 아이콘, 공유 카드를 만듭니다. 실행한 뒤 `python3 tools/toon/pack.py icons`로 줄입니다. 16픽셀 탭 아이콘은 줄이면 뭉개져서 한 점씩 따로 찍었습니다. 두 명령 모두 실행한 뒤 다시 빌드합니다.
- 링크 페이지 글꼴은 Bagel Fat One과 Gabarito(SIL OFL 1.1, `src/home/fonts.LICENSE.txt`)이고 `tools/toon/font-home.py`로 필요한 글자만 남깁니다. 이름이나 링크 이름에 새 글자가 들어가면 다시 만듭니다.
- `/assets/`는 1년 동안 캐시합니다. 파일마다 내용에서 만든 버전이 주소에 붙으므로, 바뀐 파일만 다시 내려받습니다.
- `npm run build`는 소스를 묶고 `static/`의 공개 파일을 복사합니다. 생성한 `dist/`를 소스와 함께 커밋합니다.

다음 파일은 치즈 도감에서만 쓰는 예전 도트 그림입니다. 공개 페이지에는 들어가지 않습니다.

- `src/face.mjs`는 `src/face-atlas.mjs`에서 선택한 치즈의 15가지 동작과 표정을 읽고, 같은 그림을 한 번만 그려 재사용합니다. `src/cheese.mjs`는 이동 거리에 맞춰 발을 움직이고 수직 속도에 맞춰 점프 자세를 바꿉니다.
- `src/scene.mjs`가 도트 하늘과 건물, 골목, 발판, 캐릭터를 합성합니다.
- `npm run build:art`는 Playwright Chromium으로 도트 치즈 데이터, 도트 제목 그림(`src/wordmark.png`), 도트 공유 카드와 아이콘(`tools/cheese/published/`)을 만듭니다. 도감에서 고른 얼굴이나 이미지를 바꾼 뒤 실행합니다. 생성 결과를 저장소에 포함하므로 일반 빌드에는 브라우저가 필요 없습니다.

```sh
npx playwright-core install chromium webkit firefox
npm run build
npm run test:all
npm run bench
```

`npm test`는 216가지 자동 주행, 30~240Hz 표시 주기, 점프·충돌·재시작과 빌드 일치 여부를 검사합니다. `test:all`은 여기에 캔버스 픽셀 검사, Chromium·Firefox·WebKit에서 치즈로 게임을 여닫는 동작, 키보드와 터치 조작, 동작 줄이기, 화면 크기별 배치 검사를 더합니다. `bench`는 Chromium에서 화면 크기 두 가지로 32초씩 플레이하면서 프레임 간격과 JavaScript 콜백 시간을 기록합니다. 물리 기기의 표시 시간이나 GPU 실행 시간과는 다릅니다.

## 치즈 도감

`npm run studio`로 만든 `cheese-studio.html`을 브라우저로 열면 인터넷 연결 없이 시안을 비교할 수 있습니다. 얼굴형 16개와 표정 12개를 조합하고 눈·코를 한 픽셀씩 조절하거나 목도리와 귀를 바꿔 보세요. 동작을 멈추고 한 프레임씩 넘길 수 있습니다. **게임에서 보기**로 선택한 치즈와 달리거나, 저장 메뉴에서 투명 PNG, 48컷 동작 모음, 게임 HTML을 받을 수 있습니다. 도감의 하트와 수정값은 해당 브라우저에만 저장됩니다.

- `tools/cheese/catalog.mjs`에 얼굴형과 표정, `portrait.mjs`와 `profile.mjs`에 정면과 옆모습이 있습니다. 왼쪽의 ‘현재 치즈’는 3D로 바꾸기 전에 쓰던 도트 캐릭터이고, 오른쪽에서 A01을 비롯한 다른 시안을 비교할 수 있습니다. 도감과 192개 시안은 배포 파일에 포함되지 않습니다.
- 도트 치즈는 `tools/cheese/tabby.mjs`에서 얼굴과 귀를, `coat.mjs`에서 몸과 목도리를 그립니다. 두 배 해상도로 그리며 물리 좌표는 그대로 유지합니다. 화면 배율이 정수가 아니면 `src/scene.mjs`가 완성된 화면을 정수배로 키운 뒤 브라우저가 나머지만 부드럽게 맞춰 도트 크기를 고르게 유지합니다. 작은 탭 아이콘은 `mark.mjs`에서 16픽셀과 32픽셀을 각각 그립니다.
- `tools/cheese/brand.mjs`는 서울 야경과 치즈를 합성해 도트 홈 화면 아이콘과 1200×630 공유 카드를 만듭니다. `tools/build.mjs`가 아이콘과 이미지 내용에 따라 URL의 버전을 자동으로 바꿉니다.
- `tools/cheese/png.mjs`는 색상과 투명도를 유지하면서 원본 색 조합이 256개 이하면 팔레트를 사용합니다. `npm run test:studio`가 브라우저에서 이미지의 픽셀을 비교하고 시안 선택, 저장, 게임 시작을 확인합니다.

## 배포

저장소 루트의 `cloudflare.config.ts`가 `seungil.kim/*`을 `seungil-kim` Worker에 연결합니다. 배포 대상은 루트의 `dist/`입니다.

`master`에 푸시하면 Cloudflare Workers Builds가 자동으로 배포합니다. 푸시하기 전에 빌드와 전체 검사를 실행하고 `dist/`까지 커밋합니다.

```sh
npm run build && npm run test:all
```

GitHub 커밋의 `Workers Builds: seungil-kim` 검사가 성공하면 공개된 사이트를 확인합니다.

```sh
npm run verify:live
npm run verify:play
```

자동 배포를 쓸 수 없을 때는 Cloudflare에 로그인한 컴퓨터에서 직접 배포합니다.

```sh
cf deploy dist --dry-run
cf workers triggers deploy --prebuilt --dry-run
cf deploy dist --message "seungil.kim $(git rev-parse --short HEAD)"
```

`verify:live`는 공개 HTML, 아이콘, 매니페스트, 공유 이미지와 사이트맵을 소스에서 만든 결과와 대조하고 이전 이미지 URL의 이동 경로도 확인합니다. robots.txt는 Cloudflare가 덧붙이는 주석을 제외하고 지시문을 비교합니다. 이전 행성 버전은 [orbit/](orbit/README.md)에 별도로 보관합니다.
