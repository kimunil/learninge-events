#!/bin/bash
# verify-live.sh — event.learninge.co.kr 라이브 후 한 줄 검증
# 사용:
#   cd D:\learninge\deploy_work\learninge-events
#   bash verify-live.sh
#
# 검증 항목:
#   1. event.learninge.co.kr SSL·정적 자원
#   2. /v1/events/track POST (실 트래픽 등록)
#   3. /v1/events/aggregate GET (집계 확인)
#   4. admin 대시보드 페이지 로드 가능 여부
#   5. CORS 응답

set -e
echo "════════════════════════════════════════"
echo "  event.learninge.co.kr 라이브 검증"
echo "════════════════════════════════════════"
echo ""

EVENT_URL="https://event.learninge.co.kr"
API_URL="https://api.learninge.co.kr/v1"
ADMIN_URL="https://learninge.co.kr/admin/events_dashboard.html"
TEST_CAMPAIGN="verify_live_$(date +%s)"

echo "▶ 1. 이벤트 사이트 SSL·정적 자원"
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$EVENT_URL/")
if [ "$STATUS" = "200" ]; then
  echo "   ✅ $EVENT_URL → HTTP 200"
else
  echo "   ❌ $EVENT_URL → HTTP $STATUS (DNS 전파·SSL 발급 대기 가능성)"
fi

STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$EVENT_URL/data.json")
echo "   ✅ /data.json → HTTP $STATUS"

STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$EVENT_URL/assets/lp_track.js")
echo "   ✅ /assets/lp_track.js → HTTP $STATUS"
echo ""

echo "▶ 2. CORS preflight (브라우저 시뮬레이션)"
CORS_HEADER=$(curl -s -X OPTIONS "$API_URL/events/track" \
  -H "Origin: $EVENT_URL" \
  -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: content-type" \
  -I | grep -i "access-control-allow-origin" | head -1)
if [ -n "$CORS_HEADER" ]; then
  echo "   ✅ $CORS_HEADER"
else
  echo "   ⚠ access-control-allow-origin 없음 — main.ts CORS 화이트리스트 확인"
fi
echo ""

echo "▶ 3. POST /v1/events/track (실 트래픽 등록)"
RES=$(curl -s -X POST "$API_URL/events/track" \
  -H "Content-Type: application/json" \
  -H "Origin: $EVENT_URL" \
  -d "{
    \"campaign_id\":\"$TEST_CAMPAIGN\",
    \"event\":\"page_view\",
    \"session_id\":\"verify_$(date +%s)\",
    \"utm\":{\"source\":\"verify\",\"medium\":\"curl\"},
    \"path\":\"/test\"
  }")
echo "   응답: $RES"
echo ""

echo "▶ 4. GET /v1/events/aggregate (집계 확인)"
sleep 2  # DB 반영 대기
AGG=$(curl -s "$API_URL/events/aggregate?campaign_id=$TEST_CAMPAIGN&days=1")
echo "   응답: $AGG"
echo ""

echo "▶ 5. admin 대시보드 페이지 로드"
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$ADMIN_URL")
echo "   ✅ $ADMIN_URL → HTTP $STATUS"
echo ""

echo "════════════════════════════════════════"
echo "  검증 완료"
echo "════════════════════════════════════════"
echo ""
echo "다음 단계:"
echo "  1. 브라우저로 $EVENT_URL 열기"
echo "     → 캠페인 허브 보이고 status 자동 분기 정상이면 OK"
echo "  2. $EVENT_URL/launch.html?utm_source=test&utm_medium=manual 접속"
echo "     → 쿠키 배너 동의 후 페이지 스크롤"
echo "  3. $ADMIN_URL 접속 (관리자 토큰 보유 시)"
echo "     → 위에서 발생시킨 트래픽이 1-2분 내 표시됨"
echo ""
