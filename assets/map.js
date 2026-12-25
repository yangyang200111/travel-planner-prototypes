/* =========================================================
   Xi'an schematic trip map renderer (static prototype)
   - lon/lat projection with zoom + center
   - procedural city blocks, parks, water, roads, city wall
   - day-colored routes, spread markers, collision-avoiding labels
   ========================================================= */
(function () {
  const POIS = [
    { id: 'hotel', type: 'hotel', day: 0, n: 'H', label: '住宿 · 钟楼', lat: 34.2562, lng: 108.9450 },
    { id: 'wall', type: 'spot', day: 1, n: 1, label: '城墙 · 永宁门', lat: 34.2500, lng: 108.9463 },
    { id: 'muslim', type: 'spot', day: 1, n: 2, label: '回民街', lat: 34.2648, lng: 108.9406 },
    { id: 'shaanxi', type: 'spot', day: 2, n: 1, label: '陕西历史博物馆', lat: 34.2245, lng: 108.9530 },
    { id: 'pagoda', type: 'spot', day: 2, n: 2, label: '大雁塔', lat: 34.2182, lng: 108.9640 },
    { id: 'night', type: 'spot', day: 2, n: 3, label: '大唐不夜城', lat: 34.2158, lng: 108.9678 },
    { id: 'xiaoyan', type: 'spot', day: 3, n: 1, label: '小雁塔', lat: 34.2440, lng: 108.9420 }
  ];
  const DAY_COLORS = { 1: '#0F7B72', 2: '#D97706', 3: '#6D4AE0' };
  const ROUTES = {
    1: [['hotel', 'wall', 'muslim', 'hotel']],
    2: [['hotel', 'shaanxi', 'pagoda', 'night', 'hotel']],
    3: [['hotel', 'xiaoyan'], ['xiaoyan', 'hotel']]
  };

  // base geography (lon/lat)
  const WALL = { w: 108.9356, e: 108.9556, s: 34.2490, n: 34.2708 };
  const PARKS = [
    [108.9500, 34.2672, 0.0046, 0.0018], // 革命公园
    [108.9412, 34.2678, 0.0032, 0.0015], // 莲湖公园
    [108.9636, 34.2562, 0.0072, 0.0036], // 兴庆宫公园
    [108.9418, 34.2442, 0.0044, 0.0028], // 小雁塔 / 西安博物院
    [108.9638, 34.2192, 0.0052, 0.0034], // 大慈恩寺
    [108.9725, 34.2152, 0.0062, 0.0042], // 大唐芙蓉园
    [108.9205, 34.2462, 0.0048, 0.0028], // 丰庆公园
    [108.9278, 34.2588, 0.0030, 0.0020]  // 劳动公园
  ];
  const WATERS = [
    [108.9636, 34.2568, 0.0034, 0.0014], // 兴庆宫湖
    [108.9752, 34.2138, 0.0042, 0.0016]  // 曲江池
  ];
  const ROADS_MAJOR = [
    [[108.898, 34.261], [108.945, 34.261], [108.990, 34.261]],
    [[108.945, 34.284], [108.945, 34.261], [108.945, 34.247], [108.946, 34.230], [108.9482, 34.202]],
    [[108.930, 34.2496], [108.960, 34.2496]],
    [[108.930, 34.2716], [108.960, 34.2716]],
    [[108.9342, 34.246], [108.9342, 34.273]],
    [[108.9570, 34.246], [108.9570, 34.273]],
    [[108.896, 34.2292], [108.945, 34.2292], [108.990, 34.2292]],
    [[108.936, 34.2222], [108.986, 34.2222]],
    [[108.896, 34.2386], [108.988, 34.2386]],
    [[108.9305, 34.204], [108.9305, 34.280]],
    [[108.9376, 34.204], [108.9376, 34.2496]],
    [[108.9630, 34.274], [108.9630, 34.2292], [108.9640, 34.204]],
    [[108.9702, 34.204], [108.9702, 34.274]],
    [[108.9540, 34.204], [108.9540, 34.2496]],
    [[108.9210, 34.204], [108.9210, 34.264]],
    [[108.896, 34.2088], [108.988, 34.2088]]
  ];
  const ROADS_MINOR = [
    [[108.9492, 34.261], [108.9492, 34.2716]],
    [[108.945, 34.2652], [108.9578, 34.2652]],
    [[108.9358, 34.2652], [108.945, 34.2652]],
    [[108.9398, 34.2576], [108.9466, 34.2576]],
    [[108.9466, 34.2520], [108.9560, 34.2520]],
    [[108.9378, 34.2644], [108.9442, 34.2644]],
    [[108.9336, 34.2630], [108.9398, 34.2630]],
    [[108.9552, 34.214], [108.9552, 34.230]],
    [[108.9580, 34.2162], [108.9735, 34.2162]],
    [[108.9678, 34.210], [108.9678, 34.223]],
    [[108.948, 34.2386], [108.959, 34.2386]]
  ];
  const AREA_LABELS = [
    ['明城墙', 108.9490, 34.2680],
    ['小寨', 108.9515, 34.2326],
    ['曲江新区', 108.9780, 34.2222],
    ['兴庆宫', 108.9640, 34.2598]
  ];

  function hash(i, j) {
    let h = (i * 374761393 + j * 668265263) ^ 0x5bf03635;
    h = (h ^ (h >> 13)) * 1274126177;
    return ((h ^ (h >> 16)) >>> 0) / 4294967295;
  }

  function smoothPath(pts) {
    if (pts.length < 2) return '';
    if (pts.length === 2) return `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)} L${pts[1][0].toFixed(1)},${pts[1][1].toFixed(1)}`;
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2;
      const my = (pts[i][1] + pts[i + 1][1]) / 2;
      d += ` Q${pts[i][0].toFixed(1)},${pts[i][1].toFixed(1)} ${mx.toFixed(1)},${my.toFixed(1)}`;
    }
    const l = pts[pts.length - 1];
    d += ` L${l[0].toFixed(1)},${l[1].toFixed(1)}`;
    return d;
  }

  function bedPath(cx, cy, s, color) {
    // simple bed glyph centered at cx,cy scaled by s (~1 for 22px icon)
    return `<g transform="translate(${cx - 11 * s},${cy - 11 * s}) scale(${s})" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 18V7"/><path d="M3 14h18v4"/><path d="M6 10h5a2 2 0 0 1 2 2v2H6z"/><circle cx="17.5" cy="10.8" r="1.6"/>
    </g>`;
  }

  window.renderTripMap = function (container, opts) {
    opts = opts || {};
    const W = opts.width || container.clientWidth || 680;
    const H = opts.height || container.clientHeight || 620;
    const zoom = opts.zoom || 1;
    const cx = opts.cx != null ? opts.cx : 108.9515;
    const cy = opts.cy != null ? opts.cy : 34.2425;
    const minDist = opts.minDist || 32;
    const routeW = opts.routeW || 3.2;
    const showLabels = opts.labels !== false;
    const filter = opts.filter || 0;

    const cos = Math.cos(34.24 * Math.PI / 180);
    const latSpan = 0.074 / zoom;
    const lonSpan = latSpan * (W / H) / cos;
    const sx = lng => W / 2 + (lng - cx) / lonSpan * W;
    const sy = lat => H / 2 - (lat - cy) / latSpan * H;
    const k = Math.sqrt(zoom); // stroke scaling

    const UID = 'm' + Math.random().toString(36).slice(2, 8);
    let s = '';
    s += `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" style="display:block;width:100%;height:100%">`;
    s += `<defs>
      <linearGradient id="${UID}bg" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="#F1F7F3"/><stop offset="1" stop-color="#E7F1EC"/></linearGradient>
      <pattern id="${UID}dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.9" fill="#C7DAD3"/></pattern>
      <filter id="${UID}sh" x="-60%" y="-60%" width="220%" height="220%"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#0A3A36" flood-opacity="0.22"/></filter>
      <filter id="${UID}sh2" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#0A3A36" flood-opacity="0.16"/></filter>
      <clipPath id="${UID}clip"><rect x="0" y="0" width="${W}" height="${H}" rx="0"/></clipPath>
    </defs>`;
    s += `<rect width="${W}" height="${H}" fill="url(#${UID}bg)"/><rect width="${W}" height="${H}" fill="url(#${UID}dots)" opacity="0.55"/>`;
    s += `<g clip-path="url(#${UID}clip)">`;

    // ---- procedural city blocks (geo grid) ----
    const latStart = 34.198, latStep = 0.0050, lonStep = 0.0060;
    for (let i = 0; i < 20; i++) {
      const la = latStart + i * latStep;
      for (let j = 0; j < 20; j++) {
        const lo = 108.890 + j * lonStep;
        const r = hash(i + 7, j + 3);
        if (r < 0.16) continue; // gaps / plazas
        const x1 = sx(lo + 0.0007), x2 = sx(lo + lonStep - 0.0008);
        const y1 = sy(la + latStep - 0.0007), y2 = sy(la + 0.0007);
        if (x2 < -20 || x1 > W + 20 || y2 < -20 || y1 > H + 20) continue;
        const fill = r > 0.72 ? '#F2F8F4' : (r > 0.45 ? '#F7FBF9' : '#EFF6F1');
        s += `<rect x="${x1.toFixed(1)}" y="${y1.toFixed(1)}" width="${(x2 - x1).toFixed(1)}" height="${(y2 - y1).toFixed(1)}" rx="${(3.2 * k).toFixed(1)}" fill="${fill}"/>`;
      }
    }

    // ---- parks ----
    PARKS.forEach(p => {
      const x = sx(p[0]), y = sy(p[1]), rx = p[2] / lonSpan * W, ry = p[3] / latSpan * H;
      s += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="#D3EBDA" stroke="#C3E2CC" stroke-width="1"/>`;
      // tiny tree dots
      const n = 3;
      for (let t = 0; t < n; t++) {
        const ang = (t / n) * 6.283 + (p[0] * 97 % 3);
        s += `<circle cx="${(x + Math.cos(ang) * rx * 0.45).toFixed(1)}" cy="${(y + Math.sin(ang) * ry * 0.42).toFixed(1)}" r="${(2.1 * k).toFixed(1)}" fill="#B7DCC2"/>`;
      }
    });

    // ---- water ----
    WATERS.forEach(p => {
      const x = sx(p[0]), y = sy(p[1]), rx = p[2] / lonSpan * W, ry = p[3] / latSpan * H;
      s += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="#C5E3F4" stroke="#B2D7EC" stroke-width="1"/>`;
    });

    // ---- roads ----
    const drawRoad = (pts, w, casing, fill) => {
      const d = smoothPath(pts.map(p => [sx(p[0]), sy(p[1])]));
      return `<path d="${d}" fill="none" stroke="${casing}" stroke-width="${(w + 2.4 * k).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${fill}" stroke-width="${w.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    };
    ROADS_MINOR.forEach(r => { s += drawRoad(r, 3.2 * k, '#D4E3DD', '#FBFDFC'); });
    ROADS_MAJOR.forEach(r => { s += drawRoad(r, 5.4 * k, '#C8DBD4', '#FFFFFF'); });

    // ---- city wall + moat ----
    const wx = sx(WALL.w), wy = sy(WALL.n), ww = sx(WALL.e) - wx, wh = sy(WALL.s) - wy;
    const wallR = 7 * k;
    s += `<rect x="${(wx - 5 * k).toFixed(1)}" y="${(wy - 5 * k).toFixed(1)}" width="${(ww + 10 * k).toFixed(1)}" height="${(wh + 10 * k).toFixed(1)}" rx="${(wallR + 4 * k).toFixed(1)}" fill="none" stroke="#BFDFF1" stroke-width="${(5 * k).toFixed(1)}"/>`;
    s += `<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="${ww.toFixed(1)}" height="${wh.toFixed(1)}" rx="${wallR.toFixed(1)}" fill="rgba(255,249,238,0.45)" stroke="#D6BE98" stroke-width="${(3 * k).toFixed(1)}"/>`;
    s += `<rect x="${(wx + 2.5 * k).toFixed(1)}" y="${(wy + 2.5 * k).toFixed(1)}" width="${(ww - 5 * k).toFixed(1)}" height="${(wh - 5 * k).toFixed(1)}" rx="${(wallR - 2 * k).toFixed(1)}" fill="none" stroke="#E7D8BE" stroke-width="${(1 * k).toFixed(1)}" stroke-dasharray="2 4"/>`;

    // ---- area labels ----
    AREA_LABELS.forEach(a => {
      const x = sx(a[1]), y = sy(a[2]);
      if (x < 10 || x > W - 10 || y < 10 || y > H - 10) return;
      s += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-family="Noto Sans SC, Microsoft YaHei, sans-serif" font-size="${(10.5 * Math.min(k, 1.35)).toFixed(1)}" font-weight="600" fill="#8FA8A2" letter-spacing="1.2">${a[0]}</text>`;
    });

    // ---- markers: project + spread ----
    const items = POIS.filter(p => filter === 0 || p.day === 0 || p.day === filter).map(p => ({
      ...p, x: sx(p.lng), y: sy(p.lat), r: p.type === 'hotel' ? 14 : 13
    }));
    const clipX = [opts.padL || 62, W - (opts.padR || 86)], clipY = [opts.padT || 50, H - (opts.padB || 58)];
    for (let it = 0; it < 140; it++) {
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i], b = items[j];
          let dx = b.x - a.x, dy = b.y - a.y;
          let d = Math.hypot(dx, dy) || 0.001;
          const target = (a.id === 'hotel' || b.id === 'hotel') ? Math.max(minDist, 34) : minDist;
          if (d < target) {
            const push = (target - d) / 2;
            const ux = dx / d, uy = dy / d;
            // keep hotel anchored, push spot away
            if (a.id === 'hotel') { b.x += ux * push * 2; b.y += uy * push * 2; }
            else if (b.id === 'hotel') { a.x -= ux * push * 2; a.y -= uy * push * 2; }
            else { a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push; }
          }
        }
      }
      items.forEach(p => {
        if (p.id === 'hotel') return;
        p.x = Math.max(clipX[0], Math.min(clipX[1], p.x));
        p.y = Math.max(clipY[0], Math.min(clipY[1], p.y));
      });
    }
    const byId = {}; items.forEach(p => { byId[p.id] = p; });

    // ---- routes ----
    const dayOrder = [3, 1, 2].filter(d => filter === 0 || d === filter);
    dayOrder.forEach(day => {
      const color = DAY_COLORS[day];
      (ROUTES[day] || []).forEach((seq, si) => {
        const pts = seq.map(id => byId[id]).filter(Boolean).map(p => [p.x, p.y]);
        if (pts.length < 2) return;
        const d = smoothPath(pts);
        const dashed = day === 3 && si === 1;
        s += `<path d="${d}" fill="none" stroke="#ffffff" stroke-width="${(routeW + 4.4).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" opacity="0.82" ${dashed ? 'stroke-dasharray="5 6"' : ''}/>`;
        s += `<path d="${d}" fill="none" stroke="${color}" stroke-width="${routeW}" stroke-linecap="round" stroke-linejoin="round" opacity="${dashed ? 0.5 : 0.92}" ${dashed ? 'stroke-dasharray="5 6"' : ''}/>`;
      });
    });

    // ---- labels with collision avoidance ----
    const placedRects = [];
    const labelObjs = [];
    const fontSize = 11.5;
    const textW = t => {
      let w = 0;
      for (const ch of t) w += /[\u4e00-\u9fa5]/.test(ch) ? fontSize * 1.02 : fontSize * 0.62;
      return w;
    };
    const rectsOverlap = (a, b, pad) => !(a.x2 + pad < b.x1 || b.x2 + pad < a.x1 || a.y2 + pad < b.y1 || b.y2 + pad < a.y1);
    const markerRects = items.map(p => ({ x1: p.x - p.r - 3, x2: p.x + p.r + 3, y1: p.y - p.r - 3, y2: p.y + p.r + 3, id: p.id }));
    // fixed obstacles: compass (top-right) and scale bar (bottom-left)
    const kmPx = 1 / 111 / latSpan * H;
    const cpx = opts.compassX != null ? opts.compassX : W - 40;
    const cpy = opts.compassY != null ? opts.compassY : 44;
    const fixedObstacles = [
      { x1: cpx - 28, y1: cpy - 28, x2: cpx + 28, y2: cpy + 28 },
      { x1: 4, y1: H - 44, x2: Math.min(W, kmPx * 1.5 + 44), y2: H - 2 }
    ];
    const labelOrder = items.slice().sort((a, b) => (a.id === 'hotel' ? -1 : b.id === 'hotel' ? 1 : a.y - b.y));
    if (showLabels) {
      labelOrder.forEach((p) => {
        if (opts.hideLabelIds && opts.hideLabelIds.includes(p.id)) return;
        const w = textW(p.label) + 15, h = 21;
        const gap = p.r + 7;
        const cands = [
          { x: p.x + gap, y: p.y - h / 2, mode: 'right' },
          { x: p.x - gap - w, y: p.y - h / 2, mode: 'left' },
          { x: p.x - w / 2, y: p.y + gap, mode: 'bottom' },
          { x: p.x - w / 2, y: p.y - gap - h, mode: 'top' },
          { x: p.x + gap - 4, y: p.y - gap - h + 4, mode: 'tr' },
          { x: p.x - gap - w + 4, y: p.y + gap - 4, mode: 'bl' },
          { x: p.x + gap - 2, y: p.y + gap - 6, mode: 'br' },
          { x: p.x - gap - w + 2, y: p.y - gap - h + 6, mode: 'tl' }
        ];
        let chosen = null, bestScore = Infinity;
        for (const c of cands) {
          const rect = { x1: c.x, y1: c.y, x2: c.x + w, y2: c.y + h };
          let score = 0;
          score += Math.max(0, 8 - rect.x1) * 40 + Math.max(0, rect.x2 - (W - 8)) * 40 + Math.max(0, 8 - rect.y1) * 40 + Math.max(0, rect.y2 - (H - 8)) * 40;
          for (const mr of markerRects) { if (mr.id !== p.id && rectsOverlap(rect, mr, 3)) score += 500; }
          for (const ob of fixedObstacles) { if (rectsOverlap(rect, ob, 2)) score += 700; }
          for (const pr of placedRects) { if (rectsOverlap(rect, pr, 3)) score += 600; }
          if (score < bestScore) { bestScore = score; chosen = c; }
          if (score === 0) break;
        }
        placedRects.push({ x1: chosen.x, y1: chosen.y, x2: chosen.x + w, y2: chosen.y + h });
        labelObjs.push({ p, c: chosen, w, h });
      });
    }

    // route tick labels for day starts (small numbered step badges already on markers)

    // ---- draw markers ----
    items.forEach(p => {
      if (p.type === 'hotel') {
        s += `<g filter="url(#${UID}sh2)"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r + 2}" fill="#ffffff"/><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r}" fill="#F4FBF9" stroke="#0E625B" stroke-width="2.2"/>${bedPath(p.x, p.y, 0.92, '#0E625B')}</g>`;
      } else {
        const c = DAY_COLORS[p.day];
        s += `<g filter="url(#${UID}sh)"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r + 2.6}" fill="#ffffff"/><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r}" fill="${c}"/><text x="${p.x.toFixed(1)}" y="${(p.y + 4.4).toFixed(1)}" text-anchor="middle" font-family="Bahnschrift, Segoe UI, Noto Sans SC, sans-serif" font-size="13.2" font-weight="700" fill="#ffffff">${p.n}</text></g>`;
      }
    });

    // ---- draw labels ----
    labelObjs.forEach(o => {
      const { p, c, w, h } = o;
      const lx = c.x + w / 2, ly = c.y + h / 2;
      // connector from marker edge toward label center
      const dx = lx - p.x, dy = ly - p.y, dist = Math.hypot(dx, dy) || 1;
      const x1 = p.x + dx / dist * (p.r + 2), y1 = p.y + dy / dist * (p.r + 2);
      const x2 = p.x + dx / dist * Math.max(p.r + 3, dist - Math.min(w, h) * 0.32), y2 = p.y + dy / dist * Math.max(p.r + 3, dist - Math.min(w, h) * 0.32);
      s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#9DB6B0" stroke-width="1.1" opacity="0.85"/>`;
      s += `<g filter="url(#${UID}sh2)"><rect x="${c.x.toFixed(1)}" y="${c.y.toFixed(1)}" width="${w.toFixed(1)}" height="${h}" rx="6.5" fill="#ffffff" fill-opacity="0.96" stroke="#D5E5E1" stroke-width="1"/></g>`;
      s += `<text x="${(c.x + w / 2).toFixed(1)}" y="${(c.y + 14.6).toFixed(1)}" text-anchor="middle" font-family="Noto Sans SC, Microsoft YaHei, sans-serif" font-size="${fontSize}" font-weight="700" fill="#1B3835">${p.label}</text>`;
    });

    // ---- compass + scale bar ----
    s += `<g transform="translate(${cpx},${cpy})" filter="url(#${UID}sh2)"><circle cx="0" cy="0" r="21" fill="#ffffff" fill-opacity="0.95" stroke="#D5E5E1"/><path d="M0,-13 L5,6 L0,2.5 L-5,6 Z" fill="#0E625B"/><text x="0" y="-15.5" text-anchor="middle" font-size="7.5" font-weight="800" fill="#0E625B" font-family="Bahnschrift, sans-serif">N</text></g>`;
    const km = kmPx; // 1 km in px vertically
    s += `<g transform="translate(14,${H - 24})"><rect x="-6" y="-13" width="${(km * 1.5 + 26).toFixed(1)}" height="22" rx="7" fill="#ffffff" fill-opacity="0.9" stroke="#D5E5E1"/><path d="M2,0h${km.toFixed(1)}" stroke="#35504D" stroke-width="1.8" stroke-linecap="round"/><path d="M2,-3.5v7M${(2 + km).toFixed(1)},-3.5v7" stroke="#35504D" stroke-width="1.6"/><text x="${(km + 8).toFixed(1)}" y="3.5" font-size="9.5" font-weight="700" fill="#35504D" font-family="Noto Sans SC, sans-serif">约 1 km</text></g>`;

    s += `</g></svg>`;
    container.innerHTML = s;
    return { W, H, zoom, items };
  };
})();
