# 🎯 learninge-events

> 액션영어(LinguaPlay) 마케팅·이벤트 캠페인 사이트.
> 도메인: `event.learninge.co.kr`
> 메인 서비스: `learninge.co.kr` (별도 repo: `learninge-frontend`)

---

## 무엇이 들어있나

| 파일/폴더 | 용도 |
|---|---|
| `index.html` | 이벤트 허브 — 활성 캠페인 목록 자동 렌더 |
| `launch.html` | 출시 기념 — 광고 카피 5종 패턴 적용 |
| `persona-match.html` | 페르소나 매칭 테스트 — 광고 입구로 사용 |
| `first-purchase.html` | 첫 결제 50% 할인 후크 |
| `invite.html` | 친구 초대 이벤트 (둘 다 +1,000L) |
| `comeback.html` | 휴면 사용자 컴백 (D+7, D+14, D+30) |
| `data.json` | 캠페인 메타데이터 (시작/종료·UTM·카피) |
| `assets/lp_event.css` | 이벤트 전용 CSS (lp_v4.css 핵심 토큰) |
| `assets/lp_track.js` | UTM 파싱 + 이벤트 트래킹 SDK |
| `assets/characters/` | 5형제 캐릭터 이미지 (teni/bigi/tori/ini/helli) |
| `DEPLOY_GUIDE.md` | DNS · Render · UTM 운영 가이드 |
| `render.yaml` | Render Static Site 설정 |

## 운영 흐름

```
[광고 클릭] → event.learninge.co.kr/launch.html?utm_source=...
   ↓
[lp_track.js] UTM 파싱 → POST /v1/events/track
   ↓
[이벤트 페이지] CTA → learninge.co.kr/login.html?ref=<campaign_id>
   ↓
[가입 후 보너스] +1,000L (캠페인별 차등)
```

## 트래킹 데이터 모델

```js
POST https://api.learninge.co.kr/v1/events/track
{
  "campaign_id": "launch_2026_06",
  "event": "page_view" | "cta_click" | "share" | "scroll_75",
  "utm": { "source": "instagram", "medium": "reels", "campaign": "..." },
  "ref": "...",         // 친구 초대 코드
  "session_id": "...",  // localStorage 기반 1년 익명 식별자
  "timestamp": 1234567890
}
```

서버는 `event_logs` 테이블에 저장하고, 5분마다 Postgres aggregation 으로 캠페인별 CTR/전환율 집계.

## 신규 캠페인 추가

1. `data.json`의 `campaigns[]`에 항목 추가 (id, title, dates, utm, copy)
2. 페이지 신규일 경우: 새 HTML 파일 + lp_event.css·lp_track.js 임포트
3. 푸시·SNS 공유 시 UTM 자동 부착되도록 `data.json`의 `share_links`에 등록
4. 7일 후 백엔드에서 CTR 30% 이하 캠페인 자동 알림 (admin 대시보드)

## 운영 권한 분리

- **마케터**: `data.json` + `*.html` 내 copy 텍스트 영역만 수정
- **개발자**: `lp_track.js`, `lp_event.css`, 백엔드 endpoint
- **운영팀**: Render Dashboard에서 환경변수·도메인 관리

---

작성: 2026-05-31 · Claude Code
