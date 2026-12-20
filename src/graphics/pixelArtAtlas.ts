import { Assets, Spritesheet, Texture } from 'pixi.js'
import type { CharId } from '../data/characters'
import type { EnemyType } from '../data/stages'

export type HeroAnimState = 'idle' | 'run' | 'attack' | 'dash'
export type MonsterAtlasId = 'slime' | 'bat' | 'golem' | 'wraith' | 'boss'
export type OtherworldMonsterAtlasId = 'abyss_jellyfish' | 'rift_prism_eye' | 'clockwork_sentinel' | 'eclipse_wraith'
export type OtherworldMonsterBatch2AtlasId = 'frost_wolf' | 'arcane_grimoire' | 'mirror_harlequin' | 'glitch_cube'
export type BakedMobId = 'goblin' | 'knight' | 'stalker' | 'bomber' | 'splitter' | 'mini' | 'turret'

export interface PixelArtAssets {
  heroesSheet: Spritesheet | null
  monstersSheet: Spritesheet | null
  otherworldMonstersSheet: Spritesheet | null
  otherworldMonstersBatch2Sheet: Spritesheet | null
  paleEclipseBossSheet: Spritesheet | null
  voidSeraphBossSheet: Spritesheet | null
  weaponsOffensiveSheet: Spritesheet | null
  weaponsBloodSheet: Spritesheet | null
  heroAttackVfxSheet: Spritesheet | null
  bakedMobs: Record<BakedMobId, [Texture, Texture]>
  shadowTex: Texture
  glowTex: Texture
  starFlareTex: Texture
  crownTex: Texture
  vinylTex: [Texture, Texture, Texture] // 异次元发光星轨星盘环：基础 / 耀金 / 终极星穹
  ampDroneTex: [Texture, Texture] // 异次元悬浮棱镜星核浮游炮：待机 / 蓄能脉冲
  pickStarTex: [Texture, Texture] // 异次元锐利结晶星屑飞刃：常规 / Lv.8 炎星超武
}

function setNearest(tex: Texture): Texture {
  const anyTex = tex as unknown as Record<string, any>
  if (anyTex.source && 'scaleMode' in anyTex.source) {
    anyTex.source.scaleMode = 'nearest'
  }
  return tex
}

function enforceSheetNearest(sheet: Spritesheet): void {
  Object.values(sheet.textures).forEach((tex) => setNearest(tex))
}

/**
 * 通过字符像素矩阵 + 统一 1px 深紫黑外描边 (#140d1f) 烘焙 2 帧像素贴图
 */
function bakePixelGrid(rows: string[], palette: Record<string, string>, pixelSize = 2): Texture {
  const h = rows.length
  const w = rows[0].length
  const pad = 1
  const cw = (w + pad * 2) * pixelSize
  const ch = (h + pad * 2) * pixelSize
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false

  const isFilled = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false
    const c = rows[y][x]
    return c !== '.' && c !== ' ' && Boolean(palette[c])
  }

  // 第一遍：1px 深紫黑外描边 (#140d1f)
  ctx.fillStyle = '#140d1f'
  for (let y = -1; y <= h; y++) {
    for (let x = -1; x <= w; x++) {
      if (isFilled(x, y)) continue
      if (isFilled(x - 1, y) || isFilled(x + 1, y) || isFilled(x, y - 1) || isFilled(x, y + 1)) {
        ctx.fillRect((x + pad) * pixelSize, (y + pad) * pixelSize, pixelSize, pixelSize)
      }
    }
  }

  // 第二遍：5 色阶主体像素
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const chKey = rows[y][x]
      const col = palette[chKey]
      if (!col) continue
      ctx.fillStyle = col
      ctx.fillRect((x + pad) * pixelSize, (y + pad) * pixelSize, pixelSize, pixelSize)
    }
  }

  return setNearest(Texture.from(canvas))
}

function bakeShadowTexture(): Texture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 32
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(32, 16, 4, 32, 16, 30)
  g.addColorStop(0, 'rgba(6, 5, 12, 0.58)')
  g.addColorStop(0.7, 'rgba(6, 5, 12, 0.28)')
  g.addColorStop(1, 'rgba(6, 5, 12, 0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.ellipse(32, 16, 30, 14, 0, 0, Math.PI * 2)
  ctx.fill()
  return Texture.from(c)
}

function bakeGlowTexture(): Texture {
  const c = document.createElement('canvas')
  c.width = 96
  c.height = 96
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(48, 48, 2, 48, 48, 46)
  g.addColorStop(0, 'rgba(255, 255, 255, 0.95)')
  g.addColorStop(0.32, 'rgba(255, 255, 255, 0.45)')
  g.addColorStop(0.7, 'rgba(255, 255, 255, 0.12)')
  g.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 96, 96)
  return Texture.from(c)
}

function bakeStarFlareTexture(): Texture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d')!
  ctx.translate(32, 32)
  const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 26)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.4, 'rgba(255,255,255,0.45)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(0, -30)
  ctx.lineTo(5, -5)
  ctx.lineTo(30, 0)
  ctx.lineTo(5, 5)
  ctx.lineTo(0, 30)
  ctx.lineTo(-5, 5)
  ctx.lineTo(-30, 0)
  ctx.lineTo(-5, -5)
  ctx.closePath()
  ctx.fill()
  return Texture.from(c)
}

/** 重绘去乐队化：残影星盘 (haruhikage_score) -> 异次元发光星轨星盘环（1px #140d1f 描边 + 纯白星核） */
function bakeAstralDiscTexture(tier: 'classic' | 'gold' | 'neon'): Texture {
  const sz = 64
  const c = document.createElement('canvas')
  c.width = sz
  c.height = sz
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  const cx = 32
  const cy = 32

  const outerRing = tier === 'neon' ? '#38bdf8' : tier === 'gold' ? '#fde047' : '#f59e0b'
  const innerRing = tier === 'neon' ? '#f472b6' : tier === 'gold' ? '#fb923c' : '#fde68a'
  const coreBg = tier === 'neon' ? '#172554' : tier === 'gold' ? '#451a03' : '#1e1b4b'

  // 1px 深紫黑外描边环
  ctx.beginPath()
  ctx.arc(cx, cy, 30, 0, Math.PI * 2)
  ctx.fillStyle = '#140d1f'
  ctx.fill()

  // 外星轨光环
  ctx.beginPath()
  ctx.arc(cx, cy, 27, 0, Math.PI * 2)
  ctx.strokeStyle = outerRing
  ctx.lineWidth = 4.2
  ctx.stroke()

  // 半透暗星盘基底
  ctx.beginPath()
  ctx.arc(cx, cy, 23, 0, Math.PI * 2)
  ctx.fillStyle = coreBg
  ctx.fill()

  // 内星轨刻度环与四向能量符点
  ctx.beginPath()
  ctx.arc(cx, cy, 18, 0, Math.PI * 2)
  ctx.strokeStyle = innerRing
  ctx.lineWidth = 2.2
  ctx.stroke()

  for (let i = 0; i < 4; i++) {
    const a = (Math.PI * 0.5) * i
    const nx = cx + Math.cos(a) * 23
    const ny = cy + Math.sin(a) * 23
    ctx.beginPath()
    ctx.arc(nx, ny, 3.6, 0, Math.PI * 2)
    ctx.fillStyle = '#140d1f'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(nx, ny, 2.3, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
  }

  // 中心锐利四角星芒 + 纯白高光内芯
  ctx.beginPath()
  for (let k = 0; k < 8; k++) {
    const r = k % 2 === 0 ? 13 : 4.6
    const a = (Math.PI * k) / 4
    const px = cx + Math.cos(a) * r
    const py = cy + Math.sin(a) * r
    if (k === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fillStyle = outerRing
  ctx.fill()
  ctx.lineWidth = 1.6
  ctx.strokeStyle = '#140d1f'
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(cx, cy, 4.2, 0, Math.PI * 2)
  ctx.fillStyle = '#ffffff'
  ctx.fill()

  return setNearest(Texture.from(c))
}

/** 重绘去乐队化：浮游星核炮 (amp_turret) -> 悬浮棱镜星核浮游炮（#140d1f 外描边 + 纯白高光芯） */
function bakePrismDroneTexture(pulsing: boolean): Texture {
  const rows = pulsing
    ? [
        '......CCCC......',
        '.....CWWWWC.....',
        '....CCPPPPCC....',
        '..DDCWPPPPWCDD..',
        '.DMMCWWWWWCMMD..',
        'DMMCCWPPPPWCCMMD',
        'DMMCCWPPPPWCCMMD',
        '.DMMCWWWWWCMMD..',
        '..DDCWPPPPWCDD..',
        '....CCPPPPCC....',
        '.....CWWWWC.....',
        '......CCCC......'
      ]
    : [
        '......BBBB......',
        '.....BCCCCB.....',
        '....BCWWWWCB....',
        '..DDBCWWWWCBDD..',
        '.DMMBCWWWWCBMMD.',
        'DMMBBCWWWWCBBMMD',
        'DMMBBCWWWWCBBMMD',
        '.DMMBCWWWWCBMMD.',
        '..DDBCWWWWCBDD..',
        '....BCWWWWCB....',
        '.....BCCCCB.....',
        '......BBBB......'
      ]
  return bakePixelGrid(
    rows,
    {
      B: '#0ea5e9',
      M: '#1e1b4b',
      D: '#312e81',
      C: '#2dd4bf',
      W: '#ffffff',
      P: '#f472b6'
    },
    3
  )
}

/** 重绘去乐队化：星屑飞刃 (pick_star) -> 锐利结晶星屑飞刃（#140d1f 描边 + 纯白高光芯） */
function bakeStarShardBladeTexture(evolved: boolean): Texture {
  const rows = [
    '......H......',
    '.....HWH.....',
    '....HMWH.....',
    '...HMMWMH....',
    '..HMMWWMMH...',
    'HMMMMWWMMMMH.',
    'HWWWWWWWWWWWH',
    'HMMMMWWMMMMH.',
    '..HMMWWMMH...',
    '...HMMWMH....',
    '....HMWH.....',
    '.....HWH.....',
    '......H......'
  ]
  return bakePixelGrid(
    rows,
    evolved
      ? { H: '#fde047', M: '#ff4d8d', W: '#ffffff' }
      : { H: '#fef08a', M: '#f59e0b', W: '#ffffff' },
    3
  )
}

function bakeSevenPixelMobs(): Record<BakedMobId, [Texture, Texture]> {
  // 1. 失谐小鬼 (goblin)
  const goblinPal = { S: '#1f3a36', M: '#2f6f58', H: '#6ee7b7', E: '#ff2a6d', W: '#fef9c3', D: '#27203a' }
  const goblin0 = bakePixelGrid(
    [
      '..M......M..',
      '.MMH....HMM.',
      '..MMMMMMMM..',
      '.MMEMMMMEMM.',
      '.MMWMMMMWMM.',
      '..SSSSSSSS..',
      '.DDMMMMMMHD.',
      '.D.MMMMMM.D.',
      '...MM..MM...',
      '..SS....SS..'
    ],
    goblinPal,
    3
  )
  const goblin1 = bakePixelGrid(
    [
      '.M........M.',
      '.MMH....HMM.',
      '..MMMMMMMM..',
      '.MMEMMMMEMM.',
      '.MMWMMMMWMM.',
      '.DSSSSSSSS..',
      '..DMMMMMMHD.',
      '...MMMMMM...',
      '..MM....MM..',
      '.SS......SS.'
    ],
    goblinPal,
    3
  )

  // 2. 重甲音箱骑士 (knight)
  const knightPal = { S: '#242342', M: '#454873', H: '#94a3b8', W: '#f8fafc', R: '#ff2a6d', G: '#fbbf24' }
  const knight0 = bakePixelGrid(
    [
      '....GGGG....',
      '..HMMMMMMH..',
      '.HMMMMMMMMH.',
      '.MMWRMMRWMM.',
      '.SSSSSSSSSS.',
      'GGHMMMMMMHGG',
      'GWHMMGGMMHWG',
      'GWHMMMMMMHWG',
      '.SSMMMMMMSS.',
      '...SS..SS...'
    ],
    knightPal,
    3
  )
  const knight1 = bakePixelGrid(
    [
      '....GGGG....',
      '..HMMMMMMH..',
      '.HMMMMMMMMH.',
      '.MMWRMMRWMM.',
      '.SSSSSSSSSS.',
      'GWHMMMMMMHGG',
      'GWHMMGGMMHGG',
      'GGHMMMMMMHWG',
      '..SMMMMMMS..',
      '..SS....SS..'
    ],
    knightPal,
    3
  )

  // 3. 暗影琴弦猎手 (stalker)
  const stalkerPal = { S: '#1d1233', M: '#4c1d6e', H: '#c084fc', R: '#ff1755', W: '#ffffff' }
  const stalker0 = bakePixelGrid(
    [
      '.....HH.....',
      '....HMMH....',
      '...MMRWMM...',
      '..MMMMMMMM..',
      '.SSMMMMMMSS.',
      'W..SMMMMS..W',
      'WW..SMMS..WW',
      '....M..M....',
      '...S....S...'
    ],
    stalkerPal,
    3
  )
  const stalker1 = bakePixelGrid(
    [
      '.....HH.....',
      '....HMMH....',
      '...MMRWMM...',
      '..MMMMMMMM..',
      'W.SMMMMMMS.W',
      'WW.SMMMMS.WW',
      '...SSMMSS...',
      '...M....M...',
      '..S......S..'
    ],
    stalkerPal,
    3
  )

  // 4. 过载电容炸弹怪 (bomber)
  const bomberPal = { S: '#45121d', M: '#b91c1c', H: '#fb923c', Y: '#fef08a', W: '#ffffff', G: '#64748b' }
  const bomber0 = bakePixelGrid(
    [
      '.....YW.....',
      '.....GG.....',
      '...HHMMHH...',
      '..HMMMMMMH..',
      '.MMYMMMMYMM.',
      '.MMWMMMMWMM.',
      '.MMMMMMMMMM.',
      '..SSMMMMSS..',
      '...SS..SS...'
    ],
    bomberPal,
    3
  )
  const bomber1 = bakePixelGrid(
    [
      '....WYYW....',
      '.....GG.....',
      '..HHHMMHHH..',
      '.HHMMMMMMHH.',
      '.MMWMMMMWMM.',
      '.MMYMMMMYMM.',
      '.HMMMMMMMMH.',
      '..SSMMMMSS..',
      '..SS....SS..'
    ],
    bomberPal,
    3
  )

  // 5. 裂变节拍怪 (splitter)
  const splitPal = { S: '#2c144a', M: '#7e22ce', H: '#f472b6', C: '#38bdf8', W: '#ffffff' }
  const splitter0 = bakePixelGrid(
    [
      '..HH....HH..',
      '.HMMH..HMMH.',
      '.MMCWMMWCMM.',
      '.MMMMMMMMMM.',
      '..SSMMMMSS..',
      '.HMMMMMMMMH.',
      '..SS....SS..'
    ],
    splitPal,
    3
  )
  const splitter1 = bakePixelGrid(
    [
      '.HH......HH.',
      '.HMMH..HMMH.',
      '.MMWCMMCWMM.',
      '.MMMS..SMMM.',
      '.HMMH..HMMH.',
      '..SS....SS..'
    ],
    splitPal,
    3
  )

  // 6. 裂变迷你核 (mini)
  const mini0 = bakePixelGrid(
    [
      '..HHHH..',
      '.HMMMMH.',
      '.MCWWCM.',
      '.MMMMMM.',
      '..SSSS..'
    ],
    splitPal,
    3
  )
  const mini1 = bakePixelGrid(
    [
      '.HHHHHH.',
      '.HMCWMH.',
      '.MMWWMM.',
      '..SSSS..'
    ],
    splitPal,
    3
  )

  // 7. 四向音律炮台 (turret)
  const turretPal = { S: '#1e1b2e', M: '#3f3b5c', H: '#94a3b8', R: '#ff1755', W: '#ffffff' }
  const turret0 = bakePixelGrid(
    [
      '....HH....',
      '....MM....',
      '..HMMMMH..',
      'HHMMRRMMHH',
      'MMMRWWRMMM',
      'HHMMRRMMHH',
      '..SMMMMS..',
      '....SS....'
    ],
    turretPal,
    3
  )
  const turret1 = bakePixelGrid(
    [
      '....WW....',
      '....RR....',
      '..HMMMMH..',
      'WRMMRRMMRW',
      'RRMRWWRMRR',
      'WRMMRRMMRW',
      '..SMMMMS..',
      '....RR....'
    ],
    turretPal,
    3
  )

  return {
    goblin: [goblin0, goblin1],
    knight: [knight0, knight1],
    stalker: [stalker0, stalker1],
    bomber: [bomber0, bomber1],
    splitter: [splitter0, splitter1],
    mini: [mini0, mini1],
    turret: [turret0, turret1]
  }
}

function bakeCrownTexture(): Texture {
  return bakePixelGrid(
    [
      'Y...W...Y',
      'YY.YWY.YY',
      'YYYYYYYYY',
      'OOROYOROO'
    ],
    { Y: '#fde047', W: '#ffffff', O: '#d97706', R: '#ff1755' },
    3
  )
}

export async function loadPixelArtAssets(): Promise<PixelArtAssets> {
  let heroesSheet: Spritesheet | null = null
  let monstersSheet: Spritesheet | null = null
  let otherworldMonstersSheet: Spritesheet | null = null
  let otherworldMonstersBatch2Sheet: Spritesheet | null = null
  let paleEclipseBossSheet: Spritesheet | null = null
  let voidSeraphBossSheet: Spritesheet | null = null
  let weaponsOffensiveSheet: Spritesheet | null = null
  let weaponsBloodSheet: Spritesheet | null = null
  let heroAttackVfxSheet: Spritesheet | null = null

  const loadOptional = async (url: string): Promise<Spritesheet | null> => {
    try {
      const sheet = await Assets.load<Spritesheet>(url)
      enforceSheetNearest(sheet)
      return sheet
    } catch (err) {
      console.warn(`[PixelArtAtlas] 图集加载失败: ${url}`, err)
      return null
    }
  }

  ;[
    heroesSheet,
    monstersSheet,
    otherworldMonstersSheet,
    otherworldMonstersBatch2Sheet,
    paleEclipseBossSheet,
    voidSeraphBossSheet,
    weaponsOffensiveSheet,
    weaponsBloodSheet,
    heroAttackVfxSheet
  ] = await Promise.all([
    loadOptional('./assets/sprites/heroes_sheet.json'),
    loadOptional('./assets/sprites/monsters_sheet.json'),
    loadOptional('./assets/sprites/otherworld_monsters_sheet.json'),
    loadOptional('./assets/sprites/otherworld_monsters_batch2_sheet.json'),
    loadOptional('./assets/sprites/boss_pale_eclipse_sheet.json'),
    loadOptional('./assets/sprites/boss_void_seraph_sheet.json'),
    loadOptional('./assets/sprites/weapons_offensive_sheet.json'),
    loadOptional('./assets/sprites/weapons_blood_sheet.json'),
    loadOptional('./assets/sprites/hero_attack_vfx_sheet.json')
  ])

  return {
    heroesSheet,
    monstersSheet,
    otherworldMonstersSheet,
    otherworldMonstersBatch2Sheet,
    paleEclipseBossSheet,
    voidSeraphBossSheet,
    weaponsOffensiveSheet,
    weaponsBloodSheet,
    heroAttackVfxSheet,
    bakedMobs: bakeSevenPixelMobs(),
    shadowTex: bakeShadowTexture(),
    glowTex: bakeGlowTexture(),
    starFlareTex: bakeStarFlareTexture(),
    crownTex: bakeCrownTexture(),
    vinylTex: [bakeAstralDiscTexture('classic'), bakeAstralDiscTexture('gold'), bakeAstralDiscTexture('neon')],
    ampDroneTex: [bakePrismDroneTexture(false), bakePrismDroneTexture(true)],
    pickStarTex: [bakeStarShardBladeTexture(false), bakeStarShardBladeTexture(true)]
  }
}

export function mapEnemyToAtlas(type: EnemyType): {
  atlasId?: MonsterAtlasId
  otherworldId?: OtherworldMonsterAtlasId
  otherworldBatch2Id?: OtherworldMonsterBatch2AtlasId
  paleEclipseBoss?: boolean
  voidSeraphBoss?: boolean
  bakedId?: BakedMobId
  scale: number
  tint: number
  animSpeed: number
} {
  switch (type) {
    case 'slime':
      return { atlasId: 'slime', scale: 0.25, tint: 0xffffff, animSpeed: 0.14 }
    case 'bat':
      return { atlasId: 'bat', scale: 0.25, tint: 0xffffff, animSpeed: 0.22 }
    case 'golem':
      return { atlasId: 'golem', scale: 0.31, tint: 0xffffff, animSpeed: 0.12 }
    case 'skeleton':
      return { atlasId: 'wraith', scale: 0.25, tint: 0xffffff, animSpeed: 0.14 }
    case 'wisp':
      return { atlasId: 'wraith', scale: 0.24, tint: 0x67e8f9, animSpeed: 0.16 }
    case 'mage':
      return { atlasId: 'wraith', scale: 0.27, tint: 0xe879f9, animSpeed: 0.15 }
    case 'abyss_jellyfish':
      return { otherworldId: 'abyss_jellyfish', scale: 0.24, tint: 0xffffff, animSpeed: 0.16 }
    case 'rift_prism_eye':
      return { otherworldId: 'rift_prism_eye', scale: 0.24, tint: 0xffffff, animSpeed: 0.15 }
    case 'clockwork_sentinel':
      return { otherworldId: 'clockwork_sentinel', scale: 0.29, tint: 0xffffff, animSpeed: 0.12 }
    case 'eclipse_wraith':
      return { otherworldId: 'eclipse_wraith', scale: 0.26, tint: 0xffffff, animSpeed: 0.15 }
    case 'frost_wolf':
      return { otherworldBatch2Id: 'frost_wolf', scale: 0.25, tint: 0xffffff, animSpeed: 0.18 }
    case 'arcane_grimoire':
      return { otherworldBatch2Id: 'arcane_grimoire', scale: 0.25, tint: 0xffffff, animSpeed: 0.15 }
    case 'mirror_harlequin':
      return { otherworldBatch2Id: 'mirror_harlequin', scale: 0.26, tint: 0xffffff, animSpeed: 0.16 }
    case 'glitch_cube':
      return { otherworldBatch2Id: 'glitch_cube', scale: 0.24, tint: 0xffffff, animSpeed: 0.18 }
    case 'midboss':
      return { atlasId: 'boss', scale: 0.21, tint: 0xc4b5fd, animSpeed: 0.14 }
    case 'boss':
      return { atlasId: 'boss', scale: 0.27, tint: 0xffffff, animSpeed: 0.15 }
    case 'pale_eclipse':
      return { paleEclipseBoss: true, scale: 0.34, tint: 0xffffff, animSpeed: 0.12 }
    case 'void_seraph':
      return { voidSeraphBoss: true, scale: 0.34, tint: 0xffffff, animSpeed: 0.12 }
    case 'goblin':
      return { bakedId: 'goblin', scale: 1.05, tint: 0xffffff, animSpeed: 0.16 }
    case 'knight':
      return { bakedId: 'knight', scale: 1.25, tint: 0xffffff, animSpeed: 0.12 }
    case 'stalker':
      return { bakedId: 'stalker', scale: 1.15, tint: 0xffffff, animSpeed: 0.18 }
    case 'bomber':
      return { bakedId: 'bomber', scale: 1.12, tint: 0xffffff, animSpeed: 0.2 }
    case 'splitter':
      return { bakedId: 'splitter', scale: 1.22, tint: 0xffffff, animSpeed: 0.14 }
    case 'mini':
      return { bakedId: 'mini', scale: 1.0, tint: 0xffffff, animSpeed: 0.2 }
    case 'turret':
      return { bakedId: 'turret', scale: 1.25, tint: 0xffffff, animSpeed: 0.12 }
  }
}

export function getHeroAnimFrames(assets: PixelArtAssets, charId: CharId, state: HeroAnimState): Texture[] | null {
  const sheet = assets.heroesSheet
  if (!sheet) return null
  const frames = sheet.animations[`${charId}_${state}`]
  return frames && frames.length > 0 ? frames : null
}
