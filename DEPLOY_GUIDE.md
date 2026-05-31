# 🚀 배포·DNS·운영 가이드

## 0. 사용자가 해야 할 1회 셋업

### 0-1. GitHub repo 생성
```bash
# 로컬에서
cd D:\learninge\deploy_work\learninge-events
git init
git add .
git commit -m "init: learninge-events 캠페인 사이트 v1"

# GitHub 웹에서 'learninge-events' repo 생성 후
git remote add origin https://github.com/kimunil/learninge-events.git
git branch -M main
git push -u origin main
```

### 0-2. Render Static Site 신규 생성
1. Render Dashboard → New → Static Site
2. Connect Repository: `kimunil/learninge-events`
3. Branch: `main`
4. Build Command: 비워두기 (정적 파일만)
5. Publish Directory: `.`
6. Create Static Site

### 0-3. 도메인 연결 (event.learninge.co.kr)
1. Render → 생성된 사이트 → Settings → Custom Domains
2. `event.learninge.co.kr` 추가
3. Render가 표시하는 CNAME 값 (예: `xxx.onrender.com`) 복사
4. DNS 관리 (가비아·후이즈·Cloudflare 등) 에서:
   ```
   타입: CNAME
   호스트: event
   값: xxx.onrender.com
   TTL: 300
   ```
5. DNS 전파 5-30분 대기
6. Render에서 SSL 자동 발급 확인

### 0-4. 백엔드 endpoint 활성화
- `actionenglish-api` repo에 `event-tracking` 모듈 추가 (별도 commit)
- Render 백엔드 자동 재배포
- CORS 화이트리스트에 `https://event.learninge.co.kr` 추가 필요:
  ```ts
  // main.ts
  app.enableCors({
    origin: [
      'https://learninge.co.kr',
      'https://event.learninge.co.kr',  // 신규
      'http://localhost:3000',
    ],
    credentials: true,
  });
  ```

---

## 1. 캠페인 라이프사이클

### 1-1. 신규 캠페인 발행
```
[기획·카피 작성]
  ↓
[data.json 항목 추가]
  ↓
[git push] → Render 자동 배포 (1-3분)
  ↓
[광고 채널에 UTM 링크 배포]
  예: https://event.learninge.co.kr/launch.html?utm_source=instagram&utm_medium=reels&utm_campaign=launch_2026_06
  ↓
[lp_track.js가 자동으로 page_view·cta_click 전송]
```

### 1-2. 모니터링
- Render Logs: 트래픽·404
- 백엔드 `/v1/admin/events/dashboard`: 캠페인별 CTR·전환율
- 7일 후 CTR < 30% → 자동 알림 (admin 페이지)

### 1-3. 캠페인 종료
- `data.json`에서 `status: "ended"` 변경
- 페이지 자체는 유지 (영구 archive)
- 신규 트래픽은 허브(`/index.html`)로 자동 리다이렉트 (lp_track.js 처리)

---

## 2. UTM 파라미터 표준

```
?utm_source=    인스타그램 | youtube | kakao | naver-search | banner-A | 직접
?utm_medium=    reels | shorts | biz-msg | search | display | email
?utm_campaign=  launch_2026_06 | persona_test | first_purchase_50
?utm_content=   variant_a | variant_b   (A/B 테스트)
?utm_term=      (선택) 검색어
?ref=           USER-XXXX  (친구 초대 시)
```

**예시 URL**:
```
https://event.learninge.co.kr/launch.html
  ?utm_source=instagram
  &utm_medium=reels
  &utm_campaign=launch_2026_06
  &utm_content=variant_a
```

---

## 3. 데이터 보관·삭제

- `event_logs` 테이블: 90일 보관 후 자동 삭제 (Postgres cron job)
- 개인정보 X (session_id는 익명 random)
- IP 주소 X (백엔드에서 폐기, 집계만 위한 country/city는 기록)
- GDPR·개인정보보호법 cookie 배너: `lp_track.js`가 자동 표시 (사용자 동의 전엔 트래킹 안 함)

---

## 4. 비상 운영

### 4-1. 캠페인 페이지 긴급 차단
```
data.json → status: "blocked"
→ lp_track.js가 자동으로 허브로 리다이렉트
```

### 4-2. 트래픽 폭주 시
- Render Static은 CDN 자동 적용 → 정적 자원 문제 없음
- 백엔드 `/v1/events/track`만 영향 → rate limit (사용자 IP당 10 req/min) 적용 중

### 4-3. 백엔드 다운 시
- lp_track.js는 fetch 실패해도 페이지 정상 동작
- 트래킹 데이터는 localStorage에 임시 보관 → 다음 페이지 로드 시 재전송 시도

---

작성: 2026-05-31 · Claude Code
