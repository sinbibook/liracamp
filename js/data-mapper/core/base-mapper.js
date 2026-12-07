// Base Mapper - 페이지 공통 매핑 유틸 (SEO 메타태그 등)
// 기존엔 각 페이지 매퍼에 updateMetaTags가 중복 정의돼 있었으나 이곳으로 통일.
(function (global) {
  var BaseMapper = {
    // 이용안내에서 채널 전용 블록 걷어내기
    //
    // 어드민은 블록정보 탭의 켜진 블록을 `[블록명]\n내용` 으로 이어 붙여 `property.usageGuide` 를 만든다.
    // 2026-12-04 에 생긴 Trip 채널 문구 블록 4개(info_intro 소개 · info_resv 예약안내 ·
    // info_traffic 교통정보 · info_etc_airbnb 시설안내(에어비앤비))도 어드민이 채널 전용으로
    // 빼지 않아 이용안내 뒤에 붙는다(sinbibook-admin#1778 · #1781 로 수정). 내용이 앞 블록
    // (입퇴실 · 인원추가 · 바베큐 · 애견)을 되풀이해 홈페이지 이용안내가 중복으로 보였다(2026-12-07).
    // ⚠️ 블록 머리(`[블록명]`)는 첫 줄이거나 빈 줄 바로 다음 줄이다 — 블록 안 소제목은 머리로 보지 않는다.
    stripChannelBlocks: function (value) {
      if (value === null || value === undefined) return value;
      var titles = ['소개', '예약안내', '교통정보', '시설안내(에어비앤비)'];
      var lines = String(value).replace(/\r\n?/g, '\n').split('\n');
      var out = [];
      var skipping = false;
      for (var i = 0; i < lines.length; i++) {
        var m = /^\[(.+)\]$/.exec(lines[i].trim());
        if (m && (i === 0 || lines[i - 1].trim() === '')) {
          skipping = titles.indexOf(m[1].trim()) !== -1;
        }
        if (!skipping) out.push(lines[i]);
      }
      return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    },

    // realtimeBookingId 는 "실시간예약링크" 같은 플레이스홀더/설명 문구가 그대로
    // 들어올 수 있다. 그걸 href 로 쓰면 상대경로로 해석돼 404 페이지가 열리므로,
    // 실제 URL 로 보일 때만 링크로 취급하고 그 외에는 '#!'(비활성) 로 처리한다.
    getBookingUrl: function (data) {
      var raw = data && data.property && data.property.realtimeBookingId;
      if (typeof raw !== 'string') return '#!';

      var v = raw.trim();
      if (!v || v === '#!') return '#!';

      if (/^https?:\/\//i.test(v)) return v;      // http(s)://...
      if (/^\/\//.test(v)) return 'https:' + v;   // //도메인/...

      // 프로토콜 없이 도메인만 들어온 경우(booking.example.com/abc)는 https 를 붙여준다
      if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([\/?#]|$)/i.test(v)) return 'https://' + v;

      return '#!';
    },

    toPhoneList: function (value) {
      var fallbackPhone = '1833-9306';
      var list = [];
      if (Array.isArray(value)) {
        list = value.filter(function (v) { return typeof v === 'string' && v.trim(); });
      } else if (typeof value === 'string' && value.trim()) {
        list = [value];
      }
      return list.length > 0 ? list : [fallbackPhone];
    },

    getRoomGroupName: function (roomtype) {
      return String((roomtype && roomtype.groupName) || '').trim();
    },

    hasRoomGroups: function (roomtypes) {
      var self = this;
      return (roomtypes || []).some(function (rt) {
        return !!self.getRoomGroupName(rt);
      });
    },

    getRoomMenuItems: function (roomtypes, resolveName) {
      var self = this;
      var list = roomtypes || [];
      if (!this.hasRoomGroups(list)) {
        return list.map(function (rt) {
          return { label: resolveName ? resolveName(rt) : (rt && rt.name) || '', roomtype: rt, roomtypes: [rt] };
        });
      }
      var seen = {};
      var items = [];
      list.forEach(function (rt) {
        var groupName = self.getRoomGroupName(rt);
        // 그룹 숙소에서는 미그룹 객실을 메뉴에 내지 않는다.
        // 원본 헤더가 그룹만 노출하고, 미그룹 객실은 목록 / Room Preview 로만 도달한다.
        // (Room Preview 는 roomtypes[] 전체를 그리므로 영향 없다)
        if (!groupName) return;

        var label = groupName || (resolveName ? resolveName(rt) : (rt && rt.name) || '');
        if (!String(label).trim()) return;
        var key = groupName ? 'group:' + groupName : 'room:' + rt.id;
        if (!seen[key]) {
          seen[key] = { label: label, groupName: groupName, roomtype: rt, roomtypes: [rt] };
          items.push(seen[key]);
        } else {
          seen[key].roomtypes.push(rt);
        }
      });
      return items;
    },

    getRoomMenuLabel: function (item) {
      return (item && item.label) || '';
    },

    getRoomMenuRoomtype: function (item) {
      return (item && item.roomtype) || item;
    },

    getRoomMenuLink: function (item) {
      var roomtype = this.getRoomMenuRoomtype(item);
      return 'room.html?room_id=' + encodeURIComponent(roomtype && roomtype.id);
    },

    // 객실 미리보기(layout-map) 사용 여부.
    // layout-map.html 이 404 로 보내는 기준(header-footer-loader checkPageEnabled)과 같아야 한다.
    // 이 템플릿은 `sections[0].enabled === false` 일 때만 꺼짐이다(섹션이 없으면 켜짐).
    // 헤더 ROOMS 의 「미리보기」 항목 / room.html 객실 탭의 「미리보기」 칸이 같은 기준을 쓴다.
    isLayoutMapEnabled: function (data) {
      var cf = (data && data.homepage && data.homepage.customFields) || {};
      var page = cf.pages && cf.pages.layoutMap;
      var section = page && page.sections && page.sections[0];
      return !(section && section.enabled === false);
    },

    isRoomMenuItemActive: function (item, currentId) {
      if (!item || !currentId) return false;
      return (item.roomtypes || []).some(function (rt) {
        return String(rt && rt.id) === String(currentId);
      });
    },

    // SEO 메타태그 공통 처리: homepage.seo → title + description/keywords + 네이버/구글 사이트 인증
    updateMetaTags: function (data) {
      var seo = (data && data.homepage && data.homepage.seo) || {};

      // name 기반 meta 태그를 upsert (값 없으면 태그 생성 안 함 → 빈 태그 방지)
      function upsertMetaByName(name, content) {
        if (!content) return;
        var meta = document.head.querySelector('meta[name="' + name + '"]');
        if (!meta) {
          meta = document.createElement('meta');
          meta.setAttribute('name', name);
          document.head.appendChild(meta);
        }
        meta.setAttribute('content', content);
      }

      if (seo.title) {
        var titleEl = document.querySelector('title');
        if (titleEl) titleEl.textContent = seo.title;
      }

      upsertMetaByName('description', seo.description);
      upsertMetaByName('keywords', seo.keywords);
      upsertMetaByName('naver-site-verification', seo.naverSiteVerification);
      upsertMetaByName('google-site-verification', seo.googleSiteVerification);
    }
  };

  global.BaseMapper = BaseMapper;
})(window);
