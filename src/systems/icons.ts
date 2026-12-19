/**
 * 定制实体器物风格线性/块面 SVG 图标库（彻底消灭系统 Emoji）
 */
const ICON_PATHS: Record<string, string> = {
  // 8 件武装
  pick_star:
    '<path d="M12 2.5 14.8 8.3 21.2 9.1 16.5 13.6 17.7 20 12 16.9 6.3 20 7.5 13.6 2.8 9.1 9.2 8.3Z" fill="currentColor" stroke="#111" stroke-width="1.8" stroke-linejoin="miter"/><circle cx="12" cy="12" r="2.2" fill="#F4F1EA"/>',
  haruhikage_score:
    '<circle cx="12" cy="12" r="9.5" fill="#18181B" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="6" fill="none" stroke="#F4F1EA" stroke-width="1" stroke-dasharray="4 3"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="#18181B"/>',
  reverb_pedal:
    '<rect x="4" y="2.5" width="16" height="19" fill="#27272A" stroke="currentColor" stroke-width="1.8"/><circle cx="8.5" cy="7" r="1.6" fill="currentColor"/><circle cx="15.5" cy="7" r="1.6" fill="currentColor"/><rect x="7" y="12" width="10" height="6.5" fill="currentColor" stroke="#111" stroke-width="1.2"/>',
  spotlight_rig:
    '<path d="M8 3h8l2 5H6l2-5Z" fill="#27272A" stroke="currentColor" stroke-width="1.8"/><path d="M7 8l-3.5 12h17L17 8H7Z" fill="currentColor" fill-opacity="0.32" stroke="currentColor" stroke-width="1.5"/><line x1="12" y1="8" x2="12" y2="20" stroke="#F4F1EA" stroke-width="1.4"/>',
  arc_pedal:
    '<polygon points="13.5,2 5.5,13 11.5,13 9.5,22 18.5,10.5 12.5,10.5" fill="currentColor" stroke="#111" stroke-width="1.6" stroke-linejoin="miter"/>',
  amp_turret:
    '<rect x="3" y="4" width="18" height="16" fill="#27272A" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="13" r="4.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="13" r="1.7" fill="#F4F1EA"/><line x1="6" y1="7" x2="18" y2="7" stroke="#F4F1EA" stroke-width="1.6"/>',
  sakiko_keys:
    '<rect x="2.5" y="5" width="19" height="14" fill="#F4F1EA" stroke="#111" stroke-width="1.8"/><rect x="6" y="5" width="2.6" height="8.5" fill="#18181B"/><rect x="10.7" y="5" width="2.6" height="8.5" fill="#18181B"/><rect x="15.4" y="5" width="2.6" height="8.5" fill="#18181B"/><line x1="2.5" y1="16.5" x2="21.5" y2="16.5" stroke="currentColor" stroke-width="2.2"/>',
  live_ticket:
    '<path d="M12 2v20M7 4h10M8.5 8h7M9.5 12h5" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/><polygon points="12,14 16,21 8,21" fill="currentColor"/>',
  astral_orb:
    '<circle cx="12" cy="12" r="7.5" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.5" fill="#F4F1EA"/><path d="M4 12a8 3.6 -25 0 1 16 0" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  thrown_blade:
    '<path d="M19.5 3.5 14 14.5 9.5 10 19.5 3.5Z" fill="currentColor" stroke="#111" stroke-width="1.5"/><path d="M9.5 10 4.5 19.5 14 14.5" fill="#F4F1EA" stroke="currentColor" stroke-width="1.5"/>',
  prism_ricochet:
    '<polygon points="12,2.5 21,12 12,21.5 3,12" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="2"/><polygon points="12,7 16.5,12 12,17 7.5,12" fill="#F4F1EA"/>',
  orbit_swords:
    '<path d="M6 19 15 4l3 2-9 15H6Z" fill="currentColor" stroke="#111" stroke-width="1.4"/><path d="M18 19 9 4 6 6l9 15h3Z" fill="currentColor" fill-opacity="0.65" stroke="#111" stroke-width="1.4"/>',

  // 祝福与器材
  weapon_cd:
    '<circle cx="12" cy="13" r="7.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 9v4l3 2M9 3h6" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',
  weapon_size:
    '<rect x="6" y="6" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 2"/><path d="M3 8V3h5M21 8V3h-5M3 16v5h5M21 16v5h-5" fill="none" stroke="currentColor" stroke-width="2"/>',
  terrain:
    '<polygon points="3,19 9,7 14,15 17,10 21,19" fill="currentColor" stroke="#111" stroke-width="1.6"/>',
  dice:
    '<rect x="4" y="4" width="16" height="16" rx="2.5" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2"/><circle cx="8.5" cy="8.5" r="1.5" fill="#F4F1EA"/><circle cx="15.5" cy="8.5" r="1.5" fill="#F4F1EA"/><circle cx="12" cy="12" r="1.5" fill="#F4F1EA"/><circle cx="8.5" cy="15.5" r="1.5" fill="#F4F1EA"/><circle cx="15.5" cy="15.5" r="1.5" fill="#F4F1EA"/>',
  combo:
    '<path d="M4 17 10 11 14 14 20 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square"/><polygon points="20,6 15,6.5 19.5,11" fill="currentColor"/>',
  pact:
    '<path d="M12 2.5 19.5 7v10L12 21.5 4.5 17V7L12 2.5Z" fill="#7f1d1d" stroke="#f59e0b" stroke-width="1.8"/><path d="M9 9l6 6M15 9l-6 6" stroke="#fde047" stroke-width="2.2"/>',
  might:
    '<path d="M19 3l2 2-11 11-4 1 1-4L18 2z" fill="currentColor" stroke="#111" stroke-width="1.5"/><line x1="5" y1="15" x2="9" y2="19" stroke="#F4F1EA" stroke-width="2"/>',
  haste:
    '<polygon points="4,5 12,12 4,19" fill="currentColor"/><polygon points="12,5 20,12 12,19" fill="currentColor" stroke="#111" stroke-width="1.2"/>',
  agility:
    '<path d="M3 16l6-9 5 4 7-6-4 11-6-3-8 3Z" fill="currentColor" stroke="#111" stroke-width="1.5"/>',
  pickup:
    '<path d="M6 4v8a6 6 0 0 0 12 0V4h-3.5v8a2.5 2.5 0 0 1-5 0V4H6Z" fill="currentColor" stroke="#111" stroke-width="1.6"/><rect x="6" y="4" width="3.5" height="3" fill="#F4F1EA"/><rect x="14.5" y="4" width="3.5" height="3" fill="#F4F1EA"/>',
  reach:
    '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="5 3"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/><line x1="12" y1="1" x2="12" y2="5" stroke="#F4F1EA" stroke-width="2"/><line x1="12" y1="19" x2="12" y2="23" stroke="#F4F1EA" stroke-width="2"/>',
  crit:
    '<path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4Z" fill="currentColor" stroke="#111" stroke-width="1.5"/>',
  vitality:
    '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z" fill="currentColor" stroke="#111" stroke-width="1.6"/>',
  charge:
    '<rect x="6" y="5" width="12" height="16" fill="#27272A" stroke="currentColor" stroke-width="1.8"/><rect x="9.5" y="2.5" width="5" height="2.5" fill="currentColor"/><polygon points="12.5,8 9,13.5 12,13.5 11.2,18 15,12.5 12,12.5" fill="currentColor"/>',
  aegis:
    '<path d="M12 2.5 20 5.5v6.5c0 5.2-3.4 8.5-8 10-4.6-1.5-8-4.8-8-10V5.5L12 2.5Z" fill="currentColor" stroke="#111" stroke-width="1.8"/><path d="M12 5.5v13" stroke="#F4F1EA" stroke-width="1.5"/>',
  lifesteal:
    '<path d="M12 3.5c3.5 4.8 6.5 8 6.5 11.5a6.5 6.5 0 1 1-13 0c0-3.5 3-6.7 6.5-11.5Z" fill="currentColor" stroke="#111" stroke-width="1.6"/><path d="M10 14h4M12 12v4" stroke="#F4F1EA" stroke-width="1.8"/>',
  vamp:
    '<path d="M5 4h14l-2 7a5 5 0 0 1-10 0L5 4Z" fill="currentColor" stroke="#111" stroke-width="1.6"/><line x1="12" y1="16" x2="12" y2="20.5" stroke="currentColor" stroke-width="2.2"/><line x1="8" y1="20.5" x2="16" y2="20.5" stroke="currentColor" stroke-width="2.2"/>',
  regen:
    '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 12h7M12 8.5v7" stroke="currentColor" stroke-width="2.4"/>',
  overdrive:
    '<polygon points="3,18 5.5,7 10,12 12,5 14,12 18.5,7 21,18" fill="currentColor" stroke="#111" stroke-width="1.6"/>',

  // UI 图标（完全替代 Emoji）
  coin: '<polygon points="12,2 21,12 12,22 3,12" fill="#F59E0B" stroke="#111" stroke-width="1.8"/><polygon points="12,6.5 16.5,12 12,17.5 7.5,12" fill="#FEF3C7"/>',
  crystal: '<polygon points="12,1.5 20,10 12,22.5 4,10" fill="#38BDF8" stroke="#FDE047" stroke-width="1.6"/><polygon points="12,5.5 16,10.5 12,18 8,10.5" fill="#E0F2FE"/>',
  heart: '<path d="M12 20.5 4.2 12.7A4.8 4.8 0 0 1 11 5.9L12 7l1-1.1a4.8 4.8 0 0 1 6.8 6.8L12 20.5Z" fill="#FF4D8D" stroke="#111" stroke-width="1.6"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" fill="currentColor" stroke="#111" stroke-width="1.6"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="10" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 10.5V7.5a4 4 0 0 1 7.6-1.6" fill="none" stroke="currentColor" stroke-width="2"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L20 4v6h-6l2.2-2.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/>',
  pause: '<rect x="6" y="4.5" width="4.2" height="15" fill="currentColor"/><rect x="13.8" y="4.5" width="4.2" height="15" fill="currentColor"/>',
  soundOn: '<polygon points="4,9 9,9 14,4.5 14,19.5 9,15 4,15" fill="currentColor"/><path d="M17.5 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="2"/>',
  soundOff: '<polygon points="4,9 9,9 14,4.5 14,19.5 9,15 4,15" fill="currentColor"/><line x1="17" y1="9" x2="22" y2="15" stroke="#FF4D8D" stroke-width="2.2"/><line x1="22" y1="9" x2="17" y2="15" stroke="#FF4D8D" stroke-width="2.2"/>',
  trophy: '<path d="M6 4h12v5a6 6 0 0 1-12 0V4Z" fill="currentColor" stroke="#111" stroke-width="1.5"/><path d="M6 6H3v3a3 3 0 0 0 3 3M18 6h3v3a3 3 0 0 1-3 3" fill="none" stroke="currentColor" stroke-width="1.8"/><line x1="12" y1="15" x2="12" y2="20" stroke="currentColor" stroke-width="2.2"/><line x1="8" y1="20" x2="16" y2="20" stroke="currentColor" stroke-width="2.2"/>'
}

export function getSvgIcon(id: string, className = 'sc-svg-ico'): string {
  const body = ICON_PATHS[id] || ICON_PATHS.crit
  return `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`
}
