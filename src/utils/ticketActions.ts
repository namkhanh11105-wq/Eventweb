import type { EventItem, RegistrationItem } from '../types';
import { formatDateTimeVN, formatCurrencyVND } from './formatters';

export type DiscoverTimeFilter = 'all' | 'today' | 'week' | 'month';
export type DiscoverPriceFilter = 'all' | 'free' | 'paid';

function toGoogleCalendarUtcStamp(isoOrDate: string): string {
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  }
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buildGoogleCalendarUrl(
  event: Pick<EventItem, 'id' | 'title' | 'startTime' | 'endTime' | 'location' | 'description' | 'organizer'>,
  reg?: Pick<RegistrationItem, 'ticketCode' | 'ticketTierName' | 'ticketQuantity'>
): string {
  const startUtc = toGoogleCalendarUtcStamp(event.startTime);
  const rawEnd = new Date(event.endTime).getTime();
  const rawStart = new Date(event.startTime).getTime();
  const safeEndIso =
    !Number.isNaN(rawEnd) && !Number.isNaN(rawStart) && rawEnd > rawStart
      ? event.endTime
      : new Date((Number.isNaN(rawStart) ? Date.now() : rawStart) + 2 * 60 * 60 * 1000).toISOString();
  const endUtc = toGoogleCalendarUtcStamp(safeEndIso);

  const detailLines = [
    event.organizer ? `Đơn vị tổ chức: ${event.organizer}` : '',
    reg?.ticketCode ? `Mã vé QR EventFlow: ${reg.ticketCode}` : '',
    reg?.ticketTierName ? `Hạng vé: ${reg.ticketTierName}` : '',
    reg?.ticketQuantity ? `Số lượng vé: ${reg.ticketQuantity}` : '',
    event.description ? `\n${event.description.slice(0, 360)}` : '',
  ].filter(Boolean);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title || 'Sự kiện EventFlow',
    dates: `${startUtc}/${endUtc}`,
    location: event.location || 'EventFlow Venue',
    details: detailLines.join('\n'),
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function matchesEventTimeFilter(startTime: string, filter: DiscoverTimeFilter): boolean {
  if (filter === 'all') return true;
  const start = new Date(startTime);
  if (Number.isNaN(start.getTime())) return false;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  if (filter === 'today') {
    return start >= startOfToday && start <= endOfToday;
  }

  if (filter === 'week') {
    const endOfWeek = new Date(startOfToday);
    endOfWeek.setDate(startOfToday.getDate() + 7);
    endOfWeek.setHours(23, 59, 59, 999);
    return start >= startOfToday && start <= endOfWeek;
  }

  if (filter === 'month') {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    return start >= startOfMonth && start <= endOfMonth;
  }

  return true;
}

export function playCheckInSound(type: 'success' | 'error'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (type === 'success') {
      const notes = [587.33, 880]; // D5 -> A5 crisp chime
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.09);
        gain.gain.setValueAtTime(0.001, now + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.09 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.09);
        osc.stop(now + idx * 0.09 + 0.24);
      });
    } else {
      const notes = [240, 185]; // Low warning double-beep
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.13);
      });
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Ignore autoplay/WebAudio restrictions
  }
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const testLine = current ? `${current} ${word}` : word;
    if (ctx.measureText(testLine).width <= maxWidth) {
      current = testLine;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

export function downloadTicketAsPng(params: {
  reg: RegistrationItem;
  event?: EventItem | null;
  qrSourceCanvas?: HTMLCanvasElement | null;
}): void {
  const { reg, event, qrSourceCanvas } = params;
  const width = 920;
  const height = 460;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xuất ảnh Canvas.');
  }

  // Dark Galaxy Background Gradient
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#090d26');
  bgGrad.addColorStop(0.55, '#131642');
  bgGrad.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient glow
  const glow = ctx.createRadialGradient(180, 100, 10, 180, 100, 340);
  glow.addColorStop(0, 'rgba(99, 102, 241, 0.28)');
  glow.addColorStop(1, 'rgba(99, 102, 241, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Outer crisp card border
  ctx.strokeStyle = 'rgba(129, 140, 248, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(14, 14, width - 28, height - 28, 22);
  ctx.stroke();

  // Dashed divider between ticket info & QR stub
  const stubX = 610;
  ctx.save();
  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(stubX, 34);
  ctx.lineTo(stubX, height - 34);
  ctx.stroke();
  ctx.restore();

  // Left side: Brand header
  ctx.fillStyle = '#818cf8';
  ctx.font = 'bold 14px Inter, system-ui, sans-serif';
  ctx.fillText('EVENTFLOW · E-TICKET PASS', 46, 56);

  const tierLabel = reg.ticketTierName || (Number(reg.totalAmount ?? 0) > 0 ? 'Vé có phí' : 'Vé miễn phí');
  const priceLabel =
    Number(reg.totalAmount ?? 0) > 0
      ? formatCurrencyVND(reg.totalAmount, 'paid')
      : 'Miễn phí (0đ)';

  // Tier pill badge
  ctx.fillStyle = 'rgba(79, 70, 229, 0.25)';
  ctx.strokeStyle = 'rgba(129, 140, 248, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(46, 74, 240, 28, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c7d2fe';
  ctx.font = 'bold 12px Inter, system-ui, sans-serif';
  ctx.fillText(`${tierLabel} · ${reg.ticketQuantity || 1} vé · ${priceLabel}`, 58, 92);

  // Event Title
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Inter, system-ui, sans-serif';
  const titleLines = wrapCanvasText(ctx, reg.eventTitle || event?.title || 'Sự kiện EventFlow', 530, 2);
  titleLines.forEach((line, i) => {
    ctx.fillText(line, 46, 142 + i * 34);
  });

  // Event Meta (Time & Location)
  const metaStartY = 142 + titleLines.length * 34 + 18;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 12px Inter, system-ui, sans-serif';
  ctx.fillText('THỜI GIAN', 46, metaStartY);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 15px Inter, system-ui, sans-serif';
  ctx.fillText(
    event?.startTime ? formatDateTimeVN(event.startTime) : formatDateTimeVN(reg.registeredAt),
    46,
    metaStartY + 22
  );

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 12px Inter, system-ui, sans-serif';
  ctx.fillText('ĐỊA ĐIỂM', 46, metaStartY + 56);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 15px Inter, system-ui, sans-serif';
  const locLines = wrapCanvasText(ctx, event?.location || 'Địa điểm theo thông báo BTC', 530, 1);
  ctx.fillText(locLines[0] || '', 46, metaStartY + 78);

  // Attendee Info footer
  const guestY = height - 88;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.beginPath();
  ctx.roundRect(46, guestY, 530, 52, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 11px Inter, system-ui, sans-serif';
  ctx.fillText('NGƯỜI THAM DỰ', 64, guestY + 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px Inter, system-ui, sans-serif';
  ctx.fillText(`${reg.guestName} · ${reg.guestEmail}`, 64, guestY + 40);

  // Right side: Pure white QR quiet-zone box
  const qrBoxSize = 230;
  const qrBoxX = stubX + (width - stubX - qrBoxSize) / 2;
  const qrBoxY = 66;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 16);
  ctx.fill();

  if (qrSourceCanvas) {
    const pad = 16;
    ctx.drawImage(qrSourceCanvas, qrBoxX + pad, qrBoxY + pad, qrBoxSize - pad * 2, qrBoxSize - pad * 2);
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(reg.ticketCode, qrBoxX + qrBoxSize / 2, qrBoxY + qrBoxSize / 2);
    ctx.textAlign = 'left';
  }

  // Ticket code under QR
  ctx.fillStyle = '#c7d2fe';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(reg.ticketCode, stubX + (width - stubX) / 2, qrBoxY + qrBoxSize + 38);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 12px Inter, system-ui, sans-serif';
  ctx.fillText('Xuất trình mã QR tại quầy check-in', stubX + (width - stubX) / 2, qrBoxY + qrBoxSize + 64);
  ctx.textAlign = 'left';

  const url = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = url;
  link.download = `ve-eventflow-${reg.ticketCode || reg.id}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
