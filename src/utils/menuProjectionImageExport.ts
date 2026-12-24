import { formatRupiah } from './analytics';
import {
  formatProjectionDateID,
  type PeriodStaffBucket,
} from './menuProjection';

export interface MenuProjectionExportData {
  outletLabel: string;
  dateLabel: string;
  fileDateSlug: string;
  totalTargetQty: number;
  totalActualQty: number;
  totalQtyPct: number;
  totalTargetValue: number;
  totalActualValue: number;
  staffRows: PeriodStaffBucket[];
  showOutletCol?: boolean;
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getToneColors(pct: number): {
  bg: string;
  border: string;
  text: string;
  bar: string;
} {
  if (pct >= 100) {
    return {
      bg: '#ECFDF5',
      border: '#A7F3D0',
      text: '#047857',
      bar: '#10B981',
    };
  }
  if (pct >= 70) {
    return {
      bg: '#FFFBEB',
      border: '#FDE68A',
      text: '#B45309',
      bar: '#F59E0B',
    };
  }
  return {
    bg: '#FFF1F2',
    border: '#FECDD3',
    text: '#BE123C',
    bar: '#F43F5E',
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function buildMenuProjectionRecapWaText(
  data: MenuProjectionExportData,
): string {
  const lines: string[] = [
    '*MENU PROJECTION & ACHIEVEMENT REPORT*',
    `Outlet: *${data.outletLabel}*`,
    `Periode: ${data.dateLabel}`,
    `Total: *${data.totalActualQty} / ${data.totalTargetQty} Qty* (${data.totalQtyPct.toFixed(1)}%)`,
    `Nilai: ${formatRupiah(data.totalActualValue)} / ${formatRupiah(data.totalTargetValue)}`,
    '',
  ];

  if (data.staffRows.length === 0) {
    lines.push('- Belum ada data staff & target Menu Projection.');
  } else {
    data.staffRows.forEach((st, idx) => {
      const meta = [st.staffRole, data.showOutletCol ? st.outlet : '']
        .filter(Boolean)
        .join(' · ');
      lines.push(
        `${idx + 1}. *${st.staffName}*${meta ? ` (${meta})` : ''} — ${st.actualQty}/${st.targetQty} Qty (*${st.qtyPct.toFixed(1)}%*)`,
      );
      st.menus.forEach((m) => {
        lines.push(
          `   • ${m.menuName}: ${m.actualQty}/${m.targetQty} (${m.qtyPct.toFixed(0)}%)`,
        );
      });
    });
  }

  return lines.join('\n').trim();
}

export function renderMenuProjectionCanvasDataUrl(
  data: MenuProjectionExportData,
): string {
  const width = 1080;
  const padX = 40;
  const cardW = width - padX * 2;
  const headerH = 160;
  const kpiH = 112;
  const menuLineH = 26;
  const staffCardBaseH = 80;
  const staffGap = 14;

  const staffHeights = data.staffRows.map(
    (st) => staffCardBaseH + Math.max(1, st.menus.length) * menuLineH + 14,
  );
  const bodyH =
    data.staffRows.length > 0
      ? staffHeights.reduce((a, b) => a + b, 0) +
        Math.max(0, data.staffRows.length - 1) * staffGap
      : 110;
  const footerH = 74;
  const height = headerH + 26 + kpiH + 26 + 44 + bodyH + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background
  ctx.fillStyle = '#F4F5F9';
  ctx.fillRect(0, 0, width, height);

  // Header gradient
  const grad = ctx.createLinearGradient(0, 0, width, headerH);
  grad.addColorStop(0, '#1E2A8A');
  grad.addColorStop(0.55, '#3B5BDB');
  grad.addColorStop(1, '#6C3BFF');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, headerH);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '800 15px system-ui, -apple-system, sans-serif';
  ctx.fillText('OUTLET REPORT V2  •  ACHIEVEMENT REPORT', padX, 46);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 34px system-ui, -apple-system, sans-serif';
  ctx.fillText('MENU PROJECTION & TARGET STAFF', padX, 92);

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '700 19px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${data.outletLabel}   •   ${data.dateLabel}`, padX, 130);

  // KPI row
  const kpiY = headerH + 26;
  const kpiGap = 14;
  const kpiW = (cardW - kpiGap * 3) / 4;
  const overallTone = getToneColors(data.totalQtyPct);

  const kpis = [
    {
      label: 'TOTAL TARGET',
      value: `${data.totalTargetQty.toLocaleString('id-ID')} Qty`,
      sub: formatRupiah(data.totalTargetValue),
      valColor: '#0F172A',
      bg: '#FFFFFF',
      border: '#E2E8F0',
    },
    {
      label: 'TOTAL ACTUAL',
      value: `${data.totalActualQty.toLocaleString('id-ID')} Qty`,
      sub: formatRupiah(data.totalActualValue),
      valColor: '#1E2A8A',
      bg: '#EEF2FF',
      border: '#C7D2FE',
    },
    {
      label: 'ACHIEVEMENT',
      value: `${data.totalQtyPct.toFixed(1)}%`,
      sub: `${data.staffRows.length} Staff Aktif`,
      valColor: overallTone.text,
      bg: overallTone.bg,
      border: overallTone.border,
    },
    {
      label: 'TOTAL PENJUALAN',
      value: formatRupiah(data.totalActualValue),
      sub: `dari ${formatRupiah(data.totalTargetValue)}`,
      valColor: '#6C3BFF',
      bg: '#F5F2FF',
      border: '#DDD6FE',
    },
  ];

  kpis.forEach((k, idx) => {
    const kx = padX + idx * (kpiW + kpiGap);
    drawRoundedRect(ctx, kx, kpiY, kpiW, kpiH, 16);
    ctx.fillStyle = k.bg;
    ctx.fill();
    ctx.strokeStyle = k.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = '800 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(k.label, kx + 18, kpiY + 30);

    ctx.fillStyle = k.valColor;
    ctx.font = '900 22px ui-monospace, monospace';
    ctx.fillText(k.value, kx + 18, kpiY + 66);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(k.sub, kx + 18, kpiY + 92);
  });

  // Section header
  let curY = kpiY + kpiH + 26;
  ctx.fillStyle = '#1E2A8A';
  ctx.font = '900 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `DAFTAR NAMA STAFF & TARGET MENU (${data.staffRows.length} STAFF)`,
    padX,
    curY + 24,
  );
  curY += 44;

  if (data.staffRows.length === 0) {
    drawRoundedRect(ctx, padX, curY, cardW, 100, 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#64748B';
    ctx.font = '700 18px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Belum ada data Menu Projection untuk periode ini.', width / 2, curY + 58);
    ctx.textAlign = 'left';
    curY += 100;
  } else {
    data.staffRows.forEach((st, idx) => {
      const sh = staffHeights[idx];
      const tone = getToneColors(st.qtyPct);

      drawRoundedRect(ctx, padX, curY, cardW, sh, 16);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Top bar strip inside staff card
      ctx.save();
      drawRoundedRect(ctx, padX, curY, cardW, 6, 3);
      ctx.clip();
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(padX, curY, cardW, 6);
      ctx.fillStyle = tone.bar;
      ctx.fillRect(padX, curY, cardW * Math.min(1, st.qtyPct / 100), 6);
      ctx.restore();

      // Staff rank badge
      drawRoundedRect(ctx, padX + 18, curY + 20, 34, 34, 10);
      ctx.fillStyle = '#1E2A8A';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 15px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(idx + 1), padX + 35, curY + 42);
      ctx.textAlign = 'left';

      // Staff name & role
      ctx.fillStyle = '#1E2A8A';
      ctx.font = '900 19px system-ui, -apple-system, sans-serif';
      ctx.fillText(st.staffName, padX + 64, curY + 36);

      const meta = [
        st.staffRole,
        st.staffDepartment,
        data.showOutletCol ? st.outlet : '',
      ]
        .filter(Boolean)
        .join('  •  ');
      ctx.fillStyle = '#64748B';
      ctx.font = '600 13px system-ui, -apple-system, sans-serif';
      ctx.fillText(meta || '-', padX + 64, curY + 55);

      // Right achievement badge
      const badgeW = 96;
      const badgeX = padX + cardW - badgeW - 18;
      drawRoundedRect(ctx, badgeX, curY + 20, badgeW, 34, 9);
      ctx.fillStyle = tone.bg;
      ctx.fill();
      ctx.strokeStyle = tone.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = tone.text;
      ctx.font = '900 16px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${st.qtyPct.toFixed(1)}%`, badgeX + badgeW / 2, curY + 42);

      // Actual / Target qty right next to badge
      ctx.textAlign = 'right';
      ctx.fillStyle = '#0F172A';
      ctx.font = '900 17px ui-monospace, monospace';
      ctx.fillText(`${st.actualQty} / ${st.targetQty} Qty`, badgeX - 18, curY + 36);
      ctx.fillStyle = '#64748B';
      ctx.font = '600 13px ui-monospace, monospace';
      ctx.fillText(formatRupiah(st.actualValue), badgeX - 18, curY + 55);
      ctx.textAlign = 'left';

      // Divider
      ctx.strokeStyle = '#F1F5F9';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padX + 18, curY + 68);
      ctx.lineTo(padX + cardW - 18, curY + 68);
      ctx.stroke();

      // Menu rows
      let rowY = curY + 90;
      if (st.menus.length === 0) {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '600 14px system-ui, -apple-system, sans-serif';
        ctx.fillText('- Belum ada target menu.', padX + 24, rowY);
      } else {
        st.menus.forEach((m) => {
          const mt = getToneColors(m.qtyPct);
          ctx.fillStyle = '#334155';
          ctx.font = '700 14px system-ui, -apple-system, sans-serif';
          ctx.fillText(`•  ${m.menuName}`, padX + 24, rowY);

          ctx.textAlign = 'right';
          ctx.fillStyle = '#1E2A8A';
          ctx.font = '800 14px ui-monospace, monospace';
          ctx.fillText(
            `${m.actualQty} / ${m.targetQty} Qty`,
            padX + cardW - 180,
            rowY,
          );
          ctx.fillStyle = '#64748B';
          ctx.font = '600 13px ui-monospace, monospace';
          ctx.fillText(formatRupiah(m.actualValue), padX + cardW - 86, rowY);
          ctx.fillStyle = mt.text;
          ctx.font = '800 14px ui-monospace, monospace';
          ctx.fillText(`${m.qtyPct.toFixed(0)}%`, padX + cardW - 22, rowY);
          ctx.textAlign = 'left';
          rowY += menuLineH;
        });
      }

      curY += sh + staffGap;
    });
  }

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '700 14px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `MENU PROJECTION & ACHIEVEMENT  •  ${data.outletLabel}  •  ${data.dateLabel}`,
    width / 2,
    height - 28,
  );

  return canvas.toDataURL('image/png');
}

export async function copyMenuProjectionImageToClipboard(
  dataUrl: string,
): Promise<boolean> {
  if (!dataUrl || typeof navigator === 'undefined' || !navigator.clipboard?.write) {
    return false;
  }
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

export function downloadMenuProjectionImagePng(
  dataUrl: string,
  outletLabel: string,
  fileDateSlug: string,
): void {
  if (!dataUrl) return;
  const safeOutlet = outletLabel.replace(/[^a-zA-Z0-9_-]+/g, '-');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `Menu-Projection-${safeOutlet}-${fileDateSlug}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function downloadMenuProjectionHtmlFile(
  data: MenuProjectionExportData,
): void {
  const safeOutlet = data.outletLabel.replace(/[^a-zA-Z0-9_-]+/g, '-');
  const overallTone = getToneColors(data.totalQtyPct);

  const staffHtml =
    data.staffRows.length === 0
      ? '<div class="empty">Belum ada data staff & target Menu Projection untuk periode ini.</div>'
      : data.staffRows
          .map((st, idx) => {
            const tone = getToneColors(st.qtyPct);
            const meta = [
              st.staffRole,
              st.staffDepartment,
              data.showOutletCol ? st.outlet : '',
            ]
              .filter(Boolean)
              .join(' · ');
            const menuRows = st.menus
              .map((m) => {
                const mt = getToneColors(m.qtyPct);
                return `<tr>
                  <td>${escapeHtml(m.menuName)}</td>
                  <td class="num">${m.targetQty}</td>
                  <td class="num strong">${m.actualQty}</td>
                  <td class="num">${escapeHtml(formatRupiah(m.actualValue))}</td>
                  <td class="num" style="color:${mt.text};font-weight:800;">${m.qtyPct.toFixed(0)}%</td>
                </tr>`;
              })
              .join('');
            return `<div class="staff-card">
              <div class="bar"><span style="width:${Math.min(100, st.qtyPct)}%;background:${tone.bar};"></span></div>
              <div class="staff-head">
                <div>
                  <div class="staff-title"><span class="rank">${idx + 1}</span> ${escapeHtml(st.staffName)}</div>
                  ${meta ? `<div class="staff-meta">${escapeHtml(meta)}</div>` : ''}
                </div>
                <div class="staff-ach">
                  <div class="ach-nums">${st.actualQty} / ${st.targetQty} Qty</div>
                  <span class="badge" style="background:${tone.bg};border-color:${tone.border};color:${tone.text};">${st.qtyPct.toFixed(1)}%</span>
                </div>
              </div>
              <table>
                <thead><tr><th>Menu Projection</th><th class="num">Target</th><th class="num">Actual</th><th class="num">Nilai</th><th class="num">Ach.</th></tr></thead>
                <tbody>${menuRows || '<tr><td colspan="5" class="muted">Belum ada menu</td></tr>'}</tbody>
              </table>
            </div>`;
          })
          .join('');

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Menu Projection & Achievement — ${escapeHtml(data.outletLabel)}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#F4F5F9;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0F172A;padding:24px}
  .wrap{max-width:960px;margin:0 auto}
  .header{background:linear-gradient(120deg,#1E2A8A,#3B5BDB,#6C3BFF);color:#fff;padding:26px 28px;border-radius:18px;margin-bottom:18px}
  .kicker{font-size:11px;font-weight:800;letter-spacing:.08em;opacity:.85;text-transform:uppercase}
  h1{margin:6px 0 4px;font-size:26px;font-weight:900}
  .sub{font-size:14px;opacity:.92;font-weight:600}
  .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:18px}
  .kpi{background:#fff;border:1px solid #E2E8F0;border-radius:14px;padding:14px 16px}
  .kpi .lbl{font-size:10px;font-weight:800;color:#64748B;text-transform:uppercase;letter-spacing:.05em}
  .kpi .val{margin-top:6px;font-family:ui-monospace,monospace;font-size:20px;font-weight:900}
  .kpi .s{margin-top:2px;font-size:11px;color:#64748B;font-weight:600}
  .staff-card{background:#fff;border:1px solid #E2E8F0;border-radius:14px;overflow:hidden;margin-bottom:12px}
  .bar{height:5px;background:#E2E8F0}.bar span{display:block;height:100%}
  .staff-head{display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:#F8FAFC;border-bottom:1px solid #E2E8F0;gap:12px}
  .staff-title{font-size:15px;font-weight:900;color:#1E2A8A;display:flex;align-items:center;gap:8px}
  .rank{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:8px;background:#1E2A8A;color:#fff;font-size:12px;font-family:ui-monospace,monospace}
  .staff-meta{font-size:11px;color:#64748B;margin-top:2px;margin-left:32px;font-weight:600}
  .staff-ach{display:flex;align-items:center;gap:10px}
  .ach-nums{font-family:ui-monospace,monospace;font-size:14px;font-weight:800}
  .badge{padding:4px 9px;border-radius:8px;border:1px solid;font-family:ui-monospace,monospace;font-size:12px;font-weight:900}
  table{width:100%;border-collapse:collapse;font-size:12px}
  th,td{padding:8px 16px;border-bottom:1px solid #F1F5F9;text-align:left}
  th{font-size:10px;text-transform:uppercase;color:#64748B;letter-spacing:.04em}
  .num{text-align:right;font-family:ui-monospace,monospace;white-space:nowrap}
  .strong{font-weight:900;color:#1E2A8A}
  .muted,.empty{color:#64748B;text-align:center;padding:18px;background:#fff;border-radius:14px;font-weight:600}
  .toolbar{display:flex;justify-content:flex-end;margin-bottom:12px}
  .btn{background:#1E2A8A;color:#fff;border:none;border-radius:10px;padding:9px 16px;font-size:12px;font-weight:800;cursor:pointer}
  @media print{.toolbar{display:none}body{background:#fff;padding:0}}
  @media (max-width:720px){.kpis{grid-template-columns:repeat(2,1fr)}}
</style>
</head>
<body>
<div class="wrap">
  <div class="toolbar"><button class="btn" onclick="window.print()">Cetak / Simpan PDF</button></div>
  <div class="header">
    <div class="kicker">OUTLET REPORT V2 · ACHIEVEMENT REPORT</div>
    <h1>MENU PROJECTION &amp; TARGET STAFF</h1>
    <div class="sub">${escapeHtml(data.outletLabel)} &nbsp;•&nbsp; ${escapeHtml(data.dateLabel)}</div>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="lbl">Total Target</div><div class="val">${data.totalTargetQty} Qty</div><div class="s">${escapeHtml(formatRupiah(data.totalTargetValue))}</div></div>
    <div class="kpi" style="background:#EEF2FF;border-color:#C7D2FE"><div class="lbl">Total Actual</div><div class="val" style="color:#1E2A8A">${data.totalActualQty} Qty</div><div class="s">${escapeHtml(formatRupiah(data.totalActualValue))}</div></div>
    <div class="kpi" style="background:${overallTone.bg};border-color:${overallTone.border}"><div class="lbl">Achievement</div><div class="val" style="color:${overallTone.text}">${data.totalQtyPct.toFixed(1)}%</div><div class="s">${data.staffRows.length} Staff Aktif</div></div>
    <div class="kpi" style="background:#F5F2FF;border-color:#DDD6FE"><div class="lbl">Total Penjualan</div><div class="val" style="color:#6C3BFF">${escapeHtml(formatRupiah(data.totalActualValue))}</div><div class="s">dari ${escapeHtml(formatRupiah(data.totalTargetValue))}</div></div>
  </div>
  ${staffHtml}
</div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Menu-Projection-${safeOutlet}-${data.fileDateSlug}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function formatProjectionExportDateLabel(
  todayISO: string,
  rangeLabel?: string,
): string {
  return rangeLabel || formatProjectionDateID(todayISO);
}
