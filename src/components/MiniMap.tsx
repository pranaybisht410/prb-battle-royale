import { useEffect, useRef } from 'react';
import { formatTime } from '../game/storage';
import { HudSnapshot, MapZoneLabel, RadarBox } from '../game/types';

interface MiniMapProps {
  hud: HudSnapshot;
  boxes: RadarBox[];
  arenaRadius: number;
  zones?: MapZoneLabel[];
}

export function MiniMap({ hud, boxes, arenaRadius, zones = [] }: MiniMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 128;
    const half = size / 2;
    const scale = half / (arenaRadius * 1.02);

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    // Circular radar clip
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    // Base radar terrain
    ctx.fillStyle = 'rgba(13, 21, 30, 0.88)';
    ctx.fillRect(0, 0, size, size);

    // Subtle tactical grid scaled to full valley
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (let g = -240; g <= 240; g += 60) {
      const p = half + g * scale;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // Highway & village roads
    ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.fillRect(half - 5.5 * scale, 0, 11 * scale, size);
    ctx.fillRect(0, half + (22 - 5.5) * scale, size, 11 * scale);
    ctx.fillRect(half - 180 * scale, half + (-124 - 4.25) * scale, 360 * scale, 8.5 * scale);
    ctx.fillRect(half - 170 * scale, half + (118 - 4.25) * scale, 340 * scale, 8.5 * scale);

    // Terrain landmarks: River, Bridges, Houses, Factory, Bazaar & Cover walls
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.kind === 'river') ctx.fillStyle = 'rgba(8, 145, 178, 0.55)';
      else if (b.kind === 'bridge') ctx.fillStyle = 'rgba(226, 232, 240, 0.82)';
      else if (b.kind === 'factory') ctx.fillStyle = 'rgba(249, 115, 22, 0.78)';
      else if (b.kind === 'bazaar') ctx.fillStyle = 'rgba(234, 179, 8, 0.76)';
      else if (b.kind === 'house') ctx.fillStyle = 'rgba(222, 198, 168, 0.72)';
      else ctx.fillStyle = 'rgba(203, 213, 225, 0.42)';
      ctx.fillRect(
        half + (b.x - b.w / 2) * scale,
        half + (b.z - b.d / 2) * scale,
        Math.max(2, b.w * scale),
        Math.max(2, b.d * scale),
      );
    }

    // Named Bermuda-style Indian Island zone labels
    if (zones.length > 0) {
      ctx.save();
      ctx.font = 'bold 6.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < zones.length; i++) {
        const zn = zones[i];
        const zx = half + zn.x * scale;
        const zz = half + zn.z * scale;
        const shortName =
          zn.id === 'himalaya-peak'
            ? 'PEAK'
            : zn.id === 'ganga-ghat'
            ? 'GHAT'
            : zn.id === 'mandir-chowk'
            ? 'CHOWK'
            : zn.name.toUpperCase();
        ctx.fillStyle = 'rgba(11, 15, 22, 0.75)';
        ctx.fillText(shortName, zx + 0.6, zz + 0.6);
        ctx.fillStyle = 'rgba(248, 250, 252, 0.86)';
        ctx.fillText(shortName, zx, zz);
      }
      ctx.restore();
    }

    // Next safe zone ring (dashed white)
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.7)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(
      half + hud.nextZoneCenterX * scale,
      half + hud.nextZoneCenterZ * scale,
      Math.max(2, hud.nextZoneRadius * scale),
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.restore();

    // Active energy safe zone
    ctx.strokeStyle = hud.zoneShrinking ? '#ef4444' : '#06b6d4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(
      half + hud.zoneCenterX * scale,
      half + hud.zoneCenterZ * scale,
      Math.max(2, hud.zoneRadius * scale),
      0,
      Math.PI * 2,
    );
    ctx.stroke();

    // Loot, Drone & Enemy gunfire blips
    for (let i = 0; i < hud.radarBlips.length; i++) {
      const blip = hud.radarBlips[i];
      const bx = half + blip.x * scale;
      const bz = half + blip.z * scale;
      if (blip.type === 'enemy') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(bx, bz, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (blip.type === 'ally') {
        ctx.fillStyle = '#22d3ee';
        ctx.strokeStyle = '#083344';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(bx, bz, 4.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (blip.type === 'ally-down') {
        ctx.fillStyle = '#f59e0b';
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, bz, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (blip.type === 'drone') {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(bx, bz, 7, 0, Math.PI * 2);
        ctx.stroke();
      } else if (blip.type === 'plane') {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(bx, bz - 5);
        ctx.lineTo(bx + 5, bz + 3);
        ctx.lineTo(bx, bz + 1);
        ctx.lineTo(bx - 5, bz + 3);
        ctx.closePath();
        ctx.fill();
      } else if (blip.type === 'loot-gear') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(bx - 2, bz - 2, 4, 4);
      } else {
        ctx.fillStyle = blip.type === 'loot-med' ? '#fb7185' : '#fbbf24';
        ctx.fillRect(bx - 1.5, bz - 1.5, 3, 3);
      }
    }

    // Player heading cone & marker
    const px = half + hud.playerX * scale;
    const pz = half + hud.playerZ * scale;
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-hud.playerYaw);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-9, -18);
    ctx.lineTo(9, -18);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(4, 4);
    ctx.lineTo(0, 2);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // Outer ring border
    ctx.strokeStyle = hud.inSafeZone ? 'rgba(248, 250, 252, 0.32)' : '#ef4444';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(half, half, half - 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }, [hud, boxes, arenaRadius, zones]);

  return (
    <div className="relative flex flex-col items-center pointer-events-none">
      <canvas
        ref={canvasRef}
        width={128}
        height={128}
        className="w-[104px] h-[104px] sm:w-[128px] sm:h-[128px] rounded-full shadow-lg"
      />
      <div className="mt-1 font-mono-num text-[10px] font-semibold tracking-wider text-slate-100 bg-[#0b0f16]/85 px-2 py-0.5 rounded border border-white/15">
        {hud.zoneShrinking ? 'SHRINK ' : 'ZONE '}
        {formatTime(hud.zoneTimer)}
      </div>
    </div>
  );
}
