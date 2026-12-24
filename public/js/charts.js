/* رسوم SVG خفيفة بلا مكتبات: تُقرأ على شاشة هاتف بعرض 360 بكسل */

const INK = '#0f1b24';
const MUTED = '#67788a';
const TRACK = '#eef1f5';

const pct = (v) => `${Math.round(v)}%`;

/** أشرطة أفقية — تبدأ من اليمين (اتجاه القراءة العربي) */
export function barChartH(items, { max = 100, format = pct, color = 'var(--primary)', height = 36 } = {}) {
  if (!items.length) return '<p class="chart__empty">لا توجد بيانات بعد</p>';
  const W = 360;
  const labelH = 13;
  const barH = 7;
  const H = items.length * height + 6;
  const trackW = W - 8;
  const rows = items.map((item, i) => {
    const y = i * height;
    const value = Math.max(0, Math.min(max, Number(item.value) || 0));
    const w = Math.round((value / max) * trackW);
    const fill = item.color || color;
    return `
      <text x="${W - 2}" y="${y + labelH}" text-anchor="start" font-size="11.5" fill="${INK}"
        font-weight="${item.strong ? 600 : 500}">${item.label}</text>
      <text x="2" y="${y + labelH}" text-anchor="end" font-size="11.5" fill="${MUTED}"
        font-weight="600">${format(item.value, item)}</text>
      <rect x="4" y="${y + labelH + 4}" width="${trackW}" height="${barH}" rx="${barH / 2}" fill="${TRACK}"/>
      <rect x="${W - 4 - w}" y="${y + labelH + 4}" width="${Math.max(w, value > 0 ? 3 : 0)}" height="${barH}"
        rx="${barH / 2}" fill="${fill}"/>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="مخطط أشرطة أفقي">${rows}</svg>`;
}

/** أعمدة أسبوعية — الأقدم على اليمين، والقيمة فوق كل عمود */
export function columnsChart(items, { max = 100, format = pct, color = 'var(--primary)' } = {}) {
  if (!items.length) return '<p class="chart__empty">لا توجد بيانات بعد</p>';
  const W = 360;
  const H = 168;
  const top = 22;
  const bottom = 26;
  const plotH = H - top - bottom;
  const list = [...items].reverse(); // الأقدم على اليمين
  const slot = (W - 4) / list.length;
  const barW = Math.min(26, slot * 0.56);

  const grid = [0.5, 1].map((ratio) => {
    const y = top + plotH * (1 - ratio);
    return `<line x1="2" y1="${y}" x2="${W - 2}" y2="${y}" stroke="${TRACK}" stroke-width="1" stroke-dasharray="3 4"/>`;
  }).join('');

  const bars = list.map((item, i) => {
    const value = Math.max(0, Math.min(max, Number(item.value) || 0));
    const h = Math.max(3, Math.round((value / max) * plotH));
    const cx = W - 2 - slot * i - slot / 2;
    const x = cx - barW / 2;
    const y = top + plotH - h;
    const isLast = i === 0;
    return `
      <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="${Math.min(6, barW / 2)}"
        fill="${isLast ? 'var(--primary)' : color}" opacity="${isLast ? 1 : .82}"/>
      <text x="${cx}" y="${y - 6}" text-anchor="middle" font-size="10" font-weight="600" fill="${INK}">${format(item.value)}</text>
      <text x="${cx}" y="${H - 8}" text-anchor="middle" font-size="9.5" fill="${MUTED}">${item.label}</text>`;
  }).join('');

  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="مخطط أعمدة">${grid}${bars}
    <line x1="2" y1="${top + plotH}" x2="${W - 2}" y2="${top + plotH}" stroke="#d3dae3" stroke-width="1"/></svg>`;
}

/** حلقة نسب + قيمة في المركز */
export function donutChart(segments, { centerValue = '', centerLabel = '', size = 208 } = {}) {
  const total = segments.reduce((sum, s) => sum + (Number(s.value) || 0), 0);
  const R = 74;
  const CX = 104;
  const CY = 104;
  const C = 2 * Math.PI * R;
  const stroke = 20;

  let offset = 0;
  const arcs = segments.map((seg) => {
    const value = Number(seg.value) || 0;
    const len = total ? (value / total) * C : 0;
    const dash = Math.max(0, len - 2.5);
    const el = `<circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="${seg.color}" stroke-width="${stroke}"
      stroke-dasharray="${dash} ${C - dash}" stroke-dashoffset="${-offset}"
      stroke-linecap="butt" transform="rotate(-90 ${CX} ${CY})"/>`;
    offset += len;
    return el;
  }).join('');

  return `<svg viewBox="0 0 208 208" width="${size}" height="${size}" role="img"
      aria-label="${centerLabel} ${centerValue}" style="max-width:100%;height:auto;margin-inline:auto">
    <circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="${TRACK}" stroke-width="${stroke}"/>
    ${arcs}
    <text x="${CX}" y="${CY - 2}" text-anchor="middle" font-size="27" font-weight="600" fill="${INK}">${centerValue}</text>
    <text x="${CX}" y="${CY + 18}" text-anchor="middle" font-size="11" fill="${MUTED}">${centerLabel}</text>
  </svg>`;
}

export function legend(segments, { total, format = (v) => v } = {}) {
  const sum = total ?? segments.reduce((s, x) => s + (Number(x.value) || 0), 0);
  return `<div class="legend">${segments.map((seg) => {
    const share = sum ? Math.round(((Number(seg.value) || 0) / sum) * 100) : 0;
    return `<div class="legend__item">
      <span class="legend__dot" style="background:${seg.color}"></span>
      <span class="legend__label">${seg.label}</span>
      <span class="legend__value">${format(seg.value)}</span>
      <span class="legend__pct">${share}%</span>
    </div>`;
  }).join('')}</div>`;
}
