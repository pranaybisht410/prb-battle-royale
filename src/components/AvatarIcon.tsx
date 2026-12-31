import { Crosshair, Crown, Flame, Shield, Skull, Zap } from 'lucide-react';
import { AVATAR_BADGES, AvatarId } from '../game/types';

interface AvatarIconProps {
  avatarId: AvatarId;
  size?: 'sm' | 'md' | 'lg';
}

export function AvatarIcon({ avatarId, size = 'md' }: AvatarIconProps) {
  const badge = AVATAR_BADGES.find((b) => b.id === avatarId) || AVATAR_BADGES[0];
  const boxClass =
    size === 'sm' ? 'w-8 h-8 rounded-lg' : size === 'lg' ? 'w-14 h-14 rounded-xl' : 'w-11 h-11 rounded-xl';
  const iconClass = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-7 h-7' : 'w-5 h-5';

  const Icon =
    avatarId === 'crown'
      ? Crown
      : avatarId === 'shield'
      ? Shield
      : avatarId === 'skull'
      ? Skull
      : avatarId === 'flame'
      ? Flame
      : avatarId === 'bolt'
      ? Zap
      : Crosshair;

  return (
    <div
      className={`${boxClass} flex items-center justify-center border border-white/15 shrink-0`}
      style={{ backgroundColor: badge.bg, color: badge.accent }}
    >
      <Icon className={iconClass} />
    </div>
  );
}
