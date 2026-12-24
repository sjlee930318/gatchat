# 가챳

대화 주제, 여행지, 데이트 코스를 캡슐로 뽑는 웹앱입니다. 웹은 외부 패키지 없이 Node 22 이상만 있으면 되고, iOS·Android 앱은 같은 코드를 Capacitor로 감쌉니다.

```bash
npm run dev   # http://localhost:5173
```

## 처음 배포하기

1. GitHub에 빈 레포를 만들고, 레포의 Settings > Pages에서 Source를 **GitHub Actions**로 바꿉니다.
2. 이 폴더에서 올립니다.

```bash
git init -b main
git add .
git commit -m "첫 버전"
git remote add origin https://github.com/<계정>/<레포>.git
git push -u origin main
```

이후 `main`에 푸시할 때마다 자동으로 배포됩니다.

## 질문 고치기

`src/data/*.json`의 `items`에 한 줄을 추가하고 푸시하면 됩니다.

```json
{"tag": "추억", "text": "질문 내용", "note": "이어서 할 미션(생략 가능)"}
```

- `text`에 ` vs `가 하나 있으면 밸런스게임 모양으로 보입니다.
- `tag`는 화면의 종류 버튼이 됩니다.
- 새 가챠는 JSON 파일을 하나 더 만들면 생깁니다. `order`는 순서, `color`는 기계 색, `wall`은 배경색, `adult: true`는 나이 확인입니다.
- 문법 오류, 빠진 값, 중복 질문이 있으면 배포가 멈추고 기존 사이트는 그대로 유지됩니다.

## 업데이트 방식

- 빌드할 때 파일 내용으로 버전을 계산해 `version.json`에 적습니다. 직접 올릴 버전 번호는 없습니다.
- 접속할 때, 그리고 탭으로 돌아올 때(1분 간격 제한) 서버의 `version.json`을 확인합니다. 다르면 팝업으로 묻습니다.
- "지금 업데이트"를 누르면 새 파일을 모두 받아 검증한 뒤 한 번에 바꿉니다. 실패하면 쓰던 버전이 남습니다.
- "나중에"를 누르면 쓰던 버전을 유지하고 다음 접속 때 다시 묻습니다.

버전 고정은 서비스 워커가 있어야 하므로 HTTPS 또는 localhost에서 동작합니다.
## iOS·Android 앱

`main`에 푸시하면 웹과 함께 안드로이드 APK도 만들어져 `https://<계정>.github.io/<레포>/gachat.apk`에 올라갑니다. 안드로이드 폰으로 사이트를 열면 아래쪽에 "안드로이드 앱 받기" 링크가 보입니다.

새 APK를 기존 앱 위에 덮어 설치하려면 서명 키가 늘 같아야 합니다. 처음 한 번 키를 만들어 레포 Secrets에 `APK_KEYSTORE`로 넣어두세요. 키 파일은 잃어버리지 않게 보관하고 커밋하지 않습니다.

```bash
mkdir -p ~/gachat-key && cd ~/gachat-key
openssl req -x509 -newkey rsa:2048 -nodes -days 10000 -subj "/CN=gachat" -keyout key.pem -out cert.pem
openssl pkcs12 -export -name androiddebugkey -inkey key.pem -in cert.pem -out gachat.keystore -passout pass:android
base64 < gachat.keystore | gh secret set APK_KEYSTORE -R <계정>/<레포>
```

iOS는 Actions 탭의 **iOS 시뮬레이터 빌드**에서 Mac 시뮬레이터용만 만듭니다. 아이폰에는 설치되지 않습니다.

아이폰에 설치하려면 Mac과 Xcode 26 이상에서 아래를 실행하고, Signing & Capabilities에서 본인 Team을 고른 뒤 실행합니다.

```bash
npm ci
npm run app:sync
npx cap open ios      # 안드로이드는 npx cap open android
```

앱은 질문만 새로 받습니다. 접속할 때 배포된 웹사이트의 버전을 확인하고, 질문이 바뀌었으면 팝업으로 묻습니다. 화면이나 기능을 바꾸면 앱을 다시 빌드해야 합니다.

확인할 웹사이트 주소는 git 원격 주소로 자동 계산합니다. 커스텀 도메인을 쓰면 환경 변수 `SITE_URL`로 지정하세요. Actions에서는 레포의 Settings > Secrets and variables > Actions > Variables에 `SITE_URL`을 추가합니다.

앱 ID는 `com.leeseokje.gachat`입니다. 스토어에 올린 뒤에는 바꿀 수 없으니 그 전에 정하세요.

나이 확인은 본인 응답만 받는 안내이며, 실제 성인 인증이 아닙니다.
