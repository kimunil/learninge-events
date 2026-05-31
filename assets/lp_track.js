/* lp_track.js — 액션영어 이벤트 사이트 트래킹 SDK
 *
 * 자동 처리:
 *  - URL UTM 파라미터 파싱 → localStorage 저장
 *  - 페이지 로드 시 page_view 전송
 *  - data-track="이벤트명" 속성 클릭 시 자동 전송
 *  - 스크롤 75% 도달 시 scroll_75 전송
 *  - 익명 session_id 발급 (localStorage 1년)
 *  - 쿠키 배너 표시 (사용자 동의 전엔 트래킹 안 함)
 *  - 백엔드 실패 시 localStorage 큐에 보관 → 다음 방문 시 재전송
 *
 * 사용:
 *   <script src="/assets/lp_track.js" defer></script>
 *   <button data-track="cta_click" data-meta='{"variant":"a"}'>...</button>
 *
 * 공개 API:
 *   LP_EVENT.track('custom_event', {key: 'value'})
 *   LP_EVENT.utm()              // 현재 utm 반환
 *   LP_EVENT.sessionId()
 *   LP_EVENT.signupUrl(campaign) // 가입 페이지 URL 생성 (UTM·ref 자동 부착)
 */
(function () {
  'use strict';

  var API_BASE = 'https://api.learninge.co.kr/v1';
  var TRACK_ENDPOINT = API_BASE + '/events/track';
  var SIGNUP_BASE = 'https://learninge.co.kr/login.html';

  var NS = 'lp_evt_';
  var SESSION_KEY = NS + 'sid';
  var UTM_KEY = NS + 'utm';
  var QUEUE_KEY = NS + 'queue';
  var CONSENT_KEY = NS + 'consent';
  var REF_KEY = NS + 'ref';

  // ===== Storage helpers =====
  var LS = {
    get: function (k, fallback) {
      try { var v = localStorage.getItem(k); return v == null ? fallback : v; } catch (e) { return fallback; }
    },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { } }
  };

  // ===== Session ID =====
  function getSessionId() {
    var sid = LS.get(SESSION_KEY);
    if (sid) return sid;
    sid = 'sid_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    LS.set(SESSION_KEY, sid);
    return sid;
  }

  // ===== UTM parsing =====
  function parseUtm() {
    var q = new URLSearchParams(location.search);
    var utm = {};
    ['source', 'medium', 'campaign', 'content', 'term'].forEach(function (k) {
      var v = q.get('utm_' + k);
      if (v) utm[k] = v;
    });
    // ref code (친구 초대)
    var ref = q.get('ref');
    if (ref) LS.set(REF_KEY, ref);
    return utm;
  }

  function loadOrUpdateUtm() {
    var fromUrl = parseUtm();
    if (Object.keys(fromUrl).length) {
      LS.set(UTM_KEY, JSON.stringify(fromUrl));
      return fromUrl;
    }
    try {
      var stored = LS.get(UTM_KEY);
      return stored ? JSON.parse(stored) : {};
    } catch (e) { return {}; }
  }

  // ===== Consent =====
  function hasConsent() {
    return LS.get(CONSENT_KEY) === 'yes';
  }
  function setConsent(v) {
    LS.set(CONSENT_KEY, v ? 'yes' : 'no');
  }

  function maybeShowCookieBanner() {
    if (LS.get(CONSENT_KEY) != null) return; // 이미 응답함
    var div = document.createElement('div');
    div.className = 'ev-cookie';
    div.innerHTML = ''
      + '<p>이 페이지는 캠페인 효과 측정을 위해 익명 통계 데이터를 수집해요. '
      + '<a href="https://learninge.co.kr/privacy.html" style="color:#FFD700;text-decoration:underline">상세보기</a></p>'
      + '<button class="decline" type="button">거부</button>'
      + '<button class="accept" type="button">동의</button>';
    document.body.appendChild(div);
    div.querySelector('.accept').onclick = function () {
      setConsent(true);
      div.remove();
      track('consent_accept');
      flushQueue();
    };
    div.querySelector('.decline').onclick = function () {
      setConsent(false);
      div.remove();
    };
  }

  // ===== Queue (offline buffer) =====
  function getQueue() {
    try { return JSON.parse(LS.get(QUEUE_KEY) || '[]'); } catch (e) { return []; }
  }
  function setQueue(arr) {
    LS.set(QUEUE_KEY, JSON.stringify(arr.slice(-50))); // 최대 50개
  }
  function enqueue(payload) {
    var q = getQueue();
    q.push(payload);
    setQueue(q);
  }
  function flushQueue() {
    var q = getQueue();
    if (!q.length) return;
    var pending = q.slice();
    setQueue([]);
    pending.forEach(function (p) { sendNow(p); });
  }

  // ===== Send =====
  function sendNow(payload) {
    if (!hasConsent()) return; // 동의 전이면 안 보냄
    try {
      // sendBeacon 우선 (페이지 이탈 시에도 보장)
      if (navigator.sendBeacon) {
        var blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
        navigator.sendBeacon(TRACK_ENDPOINT, blob);
        return;
      }
      fetch(TRACK_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true
      }).catch(function () { enqueue(payload); });
    } catch (e) { enqueue(payload); }
  }

  function inferCampaignId() {
    // body data-campaign 우선, 없으면 페이지 경로 기반
    try {
      var b = document.body && document.body.getAttribute('data-campaign');
      if (b) return b;
    } catch (e) { }
    var path = location.pathname.replace(/^\/+|\/+$/g, '').replace(/\.html$/, '');
    return path || 'index';
  }

  // ===== Track =====
  function track(eventName, meta) {
    var payload = {
      campaign_id: inferCampaignId(),
      event: eventName || 'unknown',
      utm: loadOrUpdateUtm(),
      ref: LS.get(REF_KEY) || null,
      session_id: getSessionId(),
      timestamp: Date.now(),
      path: location.pathname,
      referrer: document.referrer || null,
      meta: meta || {}
    };
    if (!hasConsent()) {
      // 동의 전이면 queue만 (개인정보 X — 익명)
      enqueue(payload);
      return;
    }
    sendNow(payload);
  }

  // ===== Auto-binding =====
  function bindClickTracks() {
    document.addEventListener('click', function (ev) {
      var el = ev.target;
      while (el && el !== document.body) {
        if (el.getAttribute && el.getAttribute('data-track')) {
          var evt = el.getAttribute('data-track');
          var meta = {};
          try { meta = JSON.parse(el.getAttribute('data-meta') || '{}'); } catch (e) { }
          // 텍스트도 meta로 첨부
          if (!meta.label && el.textContent) {
            meta.label = el.textContent.trim().slice(0, 60);
          }
          track(evt, meta);
          break;
        }
        el = el.parentNode;
      }
    }, true);
  }

  function bindScrollDepth() {
    var fired = false;
    window.addEventListener('scroll', function () {
      if (fired) return;
      var sh = document.documentElement.scrollHeight || document.body.scrollHeight;
      var st = window.scrollY || window.pageYOffset || 0;
      var vh = window.innerHeight || 0;
      if (sh - vh <= 0) return;
      var pct = (st + vh) / sh;
      if (pct >= 0.75) {
        fired = true;
        track('scroll_75');
      }
    }, { passive: true });
  }

  function bindOutboundClicks() {
    document.addEventListener('click', function (ev) {
      var el = ev.target;
      while (el && el !== document.body) {
        if (el.tagName === 'A' && el.href) {
          var url = String(el.href);
          if (url.indexOf('learninge.co.kr') >= 0 && url.indexOf('event.learninge') < 0) {
            track('outbound_to_main', { url: url });
            break;
          }
        }
        el = el.parentNode;
      }
    }, true);
  }

  // ===== Public utility: signup URL with UTM·ref auto-attach =====
  function signupUrl(campaign) {
    var utm = loadOrUpdateUtm();
    var ref = LS.get(REF_KEY);
    var params = new URLSearchParams();
    params.set('via', 'event');
    if (campaign) params.set('campaign', campaign);
    Object.keys(utm).forEach(function (k) { params.set('utm_' + k, utm[k]); });
    if (ref) params.set('ref', ref);
    return SIGNUP_BASE + '?' + params.toString();
  }

  // ===== Init =====
  function init() {
    // utm 즉시 저장 (consent 무관 — 자체 sessionStorage)
    loadOrUpdateUtm();
    // 자동 페이지 뷰
    track('page_view');
    bindClickTracks();
    bindScrollDepth();
    bindOutboundClicks();
    flushQueue();
    maybeShowCookieBanner();

    // 가입 링크 자동 URL 생성: data-signup="campaign_id" 속성
    document.querySelectorAll('[data-signup]').forEach(function (el) {
      var c = el.getAttribute('data-signup') || inferCampaignId();
      el.setAttribute('href', signupUrl(c));
    });
  }

  // Expose
  window.LP_EVENT = {
    track: track,
    utm: loadOrUpdateUtm,
    sessionId: getSessionId,
    signupUrl: signupUrl,
    setConsent: setConsent,
    hasConsent: hasConsent
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
