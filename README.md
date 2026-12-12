# seungil.kim

Seungil Kim의 개인 링크 페이지입니다. Caelum, Ember, Pelagos, Vesper 네 행성을 선택할 수 있습니다. 드래그로 회전하고 길게 눌러 워프합니다. 사운드는 방문자가 직접 켤 때 시작합니다.

## 실행

Node.js와 Python 3이 있으면 별도의 패키지 설치 없이 작업할 수 있습니다.

```sh
node tools/page.mjs
node tools/check.mjs
python3 -m http.server 8080 --directory dist
```

브라우저에서 [로컬 홈페이지](http://localhost:8080/)를 엽니다. 정적 호스팅은 `dist/`를 문서 루트로 사용합니다.

## 수정

| 수정할 내용 | 파일 |
| --- | --- |
| 프로필, 링크, 아이콘, 메타데이터 | `source/index.html` |
| 반응형 레이아웃, 타이포그래피, 별빛 | `source/style.css` |
| 회전, 확대, 전환, 렌더링, 키보드 조작 | `dist/scene.js` |
| GPU 셰이더, 소프트웨어 렌더러 | `dist/planet.frag`, `dist/software.js` |
| 시계, 이메일 복사, 사운드 | `dist/interface.js` |
| 원본 행성 및 우주 이미지, 초기 미리보기 | `dist/assets/`, `source/preview/` |

HTML과 CSS를 수정한 뒤에는 `node tools/page.mjs`로 `dist/index.html`을 다시 만듭니다. JS와 셰이더는 표에 적힌 경로에서 직접 수정합니다. 이미지와 폰트는 저장소에 포함되어 있습니다. 폰트 라이선스는 `dist/fonts/`에 있습니다.

## 단일 HTML 내보내기

```sh
node tools/standalone.mjs
```

생성된 `seungil-kim.html`은 브라우저로 직접 열 수 있습니다. 셰이더, 워커, 이미지와 폰트가 들어 있어 별도 서버가 필요 없습니다. 외부 링크를 방문할 때는 네트워크 연결이 필요합니다.

## 조작과 확인

- 숫자 1~4와 좌우 방향키로 행성을 바꿉니다. 스페이스바를 길게 누르면 다음 행성으로 워프합니다.
- 더하기와 빼기 키로 확대와 축소를 하고 0으로 시점을 초기화합니다. Esc는 몰입 보기를 닫습니다.
- 첫 화면 별빛은 기본 1.35초, 일반 전환은 1.03초, 워프 효과는 1.44초입니다. 동작 줄이기 설정도 지원합니다.
- 변경 후 모바일과 데스크톱에서 링크 6개, 빠른 연속 선택, 회전과 워프를 확인합니다.
