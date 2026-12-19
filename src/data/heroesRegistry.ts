import type { CharId } from './characters'
import { progression } from '../systems/progression'

export type BandId = 'mygo' | 'ave_mujica'

export interface HeroStatsPreview {
  hp: number
  hpLabel: string
  speed: number
  speedLabel: string
  crit: number
  critLabel: string
  range: number
  rangeLabel: string
}

export interface HeroMeta {
  id: CharId
  name: string
  enName: string
  band: BandId
  bandName: string
  defaultUnlocked: boolean
  unlockHint: string
  accentColor: string
  accentSecondary?: string
  posterUrl: string
  posterPosition: string
  posterFit?: 'cover' | 'contain-right'
  weaponName: string
  roleTags: [string, string, string]
  summary: string
  statsPreview: HeroStatsPreview
  spriteAnimKey: CharId
  ultName: string
  ultQuote: string
  ultDesc: string
  speechLines: {
    ult: string
    noHitClear: string
    clutchKill: string
    legendaryBuy: string
  }
}

export const HEROES_REGISTRY: HeroMeta[] = [
  {
    id: 'anon',
    name: '千早爱音',
    enName: 'CHIHAYA ANON',
    band: 'mygo',
    bandName: 'MyGO!!!!!',
    defaultUnlocked: true,
    unlockHint: '初始开放',
    accentColor: '#ff5c93',
    posterUrl: './assets/posters/heroes/anon.webp',
    posterPosition: '36% 18%',
    weaponName: '星光吉他大剑',
    roleTags: ['宽弧重斩', '劈弹爆发', '武装超频'],
    summary: '高容错近中广域主手，挥剑劈碎敌方红弹触发 2 秒疾速爆发并反击星光剑气，第 3 段挥出穿透月牙剑气。',
    statsPreview: { hp: 86, hpLabel: '115+16盾', speed: 74, speedLabel: '250', crit: 52, critLabel: '14%', range: 52, rangeLabel: '近中广域' },
    spriteAnimKey: 'anon',
    ultName: '星海超频',
    ultQuote: '星海超频 · 全场看我！',
    ultDesc: '冷却 150 秒：进入 5 秒超频状态，移速 +55%、全武装伤害 +60%、全武装触发频率 +45%。',
    speechLines: {
      ult: '星海超频，全场看我！',
      noHitClear: '无伤通关，完美收尾！',
      clutchKill: '差一点，还好稳住了！',
      legendaryBuy: '这件传说秘宝太帅了！'
    }
  },
  {
    id: 'mutsumi',
    name: '若叶睦',
    enName: 'WAKABA MUTSUMI',
    band: 'ave_mujica',
    bandName: 'Ave Mujica',
    defaultUnlocked: true,
    unlockHint: '初始开放',
    accentColor: '#7de2a7',
    posterUrl: './assets/posters/heroes/mutsumi.webp',
    posterPosition: '52% 16%',
    weaponName: '翡翠光弦长弓',
    roleTags: ['超远穿透', '极速暴击', '和弦齐射'],
    summary: '高速远程穿透射手，第 4 击触发扇形和弦齐射，暴击炸开「断弦」绿白十字斩痕。',
    statsPreview: { hp: 62, hpLabel: '85', speed: 92, speedLabel: '276', crit: 88, critLabel: '22%', range: 96, rangeLabel: '超远射程' },
    spriteAnimKey: 'mutsumi',
    ultName: '静默独奏',
    ultQuote: '静默独奏 · 万矢穿弦',
    ultDesc: '向四周迸发 16 道必暴翡翠光束，随后进入 4 秒狂射状态。',
    speechLines: {
      ult: '静默独奏……开始。',
      noHitClear: '一滴血也没掉，挺好。',
      clutchKill: '……还没结束。',
      legendaryBuy: '好琴弦，顺手。'
    }
  },
  {
    id: 'sakiko',
    name: '丰川祥子',
    enName: 'TOGAWA SAKIKO',
    band: 'ave_mujica',
    bandName: 'Ave Mujica',
    defaultUnlocked: true,
    unlockHint: '初始开放',
    accentColor: '#6eb8ff',
    accentSecondary: '#f2c464',
    posterUrl: './assets/posters/heroes/sakiko.webp',
    posterPosition: '50% 8%',
    posterFit: 'contain-right',
    weaponName: '月光黑白权杖',
    roleTags: ['定点音柱', '三连和弦', '破盾震爆'],
    summary: '远程爆发与护盾大师，降下琴键法阵引爆垂直月光音柱；护盾破碎瞬间触发震波防暴毙。',
    statsPreview: { hp: 82, hpLabel: '100+28盾', speed: 68, speedLabel: '236', crit: 52, critLabel: '14%', range: 74, rangeLabel: '中远定点' },
    spriteAnimKey: 'sakiko',
    ultName: '月下终章',
    ultQuote: '月下终章 · 命运奏鸣！',
    ultDesc: '瞬间补满月影护盾，并锁定高威胁目标降下全屏必暴音柱。',
    speechLines: {
      ult: '月下终章，命运奏鸣！',
      noHitClear: '理所当然的完美终幕。',
      clutchKill: '区区杂音，休想停下乐章！',
      legendaryBuy: '唯有顶级秘宝配得上此局。'
    }
  },
  {
    id: 'tomori',
    name: '高松灯',
    enName: 'TAKAMATSU TOMORI',
    band: 'mygo',
    bandName: 'MyGO!!!!!',
    defaultUnlocked: false,
    unlockHint: '通关第 2 章「深渊荧光水母海」解锁',
    accentColor: '#77bbdd',
    posterUrl: './assets/posters/heroes/tomori.webp',
    posterPosition: '32% 24%',
    weaponName: '创可贴诗笺录',
    roleTags: ['追踪诗弹', '扩散星环', '心声击退'],
    summary: '中距释放青蓝追踪星光诗句弹，第 3 击在命中点扩散星环造成小范围击退与群伤。',
    statsPreview: { hp: 78, hpLabel: '105+12盾', speed: 74, speedLabel: '248', crit: 56, critLabel: '15%', range: 82, rangeLabel: '中远追踪' },
    spriteAnimKey: 'tomori',
    ultName: '诗超绊',
    ultQuote: '把迷茫的心声，化作星光！',
    ultDesc: '释放大范围青蓝诗光星环震退周边敌人，同时齐射 12 枚追踪诗笺弹。',
    speechLines: {
      ult: '把迷茫的心声，化作星光！',
      noHitClear: '这一次，好好坚持到最后了。',
      clutchKill: '就算害怕，也要继续向前！',
      legendaryBuy: '要好好珍藏这件宝物。'
    }
  },
  {
    id: 'soyo',
    name: '长崎爽世',
    enName: 'NAGASAKI SOYO',
    band: 'mygo',
    bandName: 'MyGO!!!!!',
    defaultUnlocked: false,
    unlockHint: '通关第 3 章「翡翠荆棘古遗迹」解锁',
    accentColor: '#f5c26b',
    posterUrl: './assets/posters/heroes/soyo.webp',
    posterPosition: '34% 18%',
    weaponName: '暖金律动贝斯',
    roleTags: ['宽幅穿透', '重低音击退', '高血厚盾'],
    summary: '向前发射厚重金光低频震荡波，兼具宽幅穿透与强力击退，稳守异界防线。',
    statsPreview: { hp: 96, hpLabel: '125+20盾', speed: 68, speedLabel: '238', crit: 46, critLabel: '12%', range: 68, rangeLabel: '中距宽波' },
    spriteAnimKey: 'soyo',
    ultName: '重力回响',
    ultQuote: '大家，一步都别想离开。',
    ultDesc: '生成 360° 重力牵引场并引爆金色低频震荡波，同时补充厚实护盾。',
    speechLines: {
      ult: '大家，一步都别想离开。',
      noHitClear: '都在掌控之中。',
      clutchKill: '还没到结束的时候。',
      legendaryBuy: '不错的收藏，收下了。'
    }
  },
  {
    id: 'taki',
    name: '椎名立希',
    enName: 'SHIINA TAKI',
    band: 'mygo',
    bandName: 'MyGO!!!!!',
    defaultUnlocked: false,
    unlockHint: '通关第 4 章「失重霓虹数据城」解锁',
    accentColor: '#a855f7',
    posterUrl: './assets/posters/heroes/taki.webp',
    posterPosition: '56% 18%',
    weaponName: '紫电双鼓棒',
    roleTags: ['交叉紫电斩', '重劈裂波', '极速攻频'],
    summary: '高频近中距交叉紫电连斩，第 3 击重劈地面激发穿透紫雷裂波并劈碎敌弹。',
    statsPreview: { hp: 80, hpLabel: '110+10盾', speed: 84, speedLabel: '262', crit: 70, critLabel: '18%', range: 56, rangeLabel: '近中高频' },
    spriteAnimKey: 'taki',
    ultName: '极速双踩',
    ultQuote: '跟不上节拍的话，就退场吧！',
    ultDesc: '释放高频雷霆鼓浪与多段连锁紫电，瞬间瓦解贴脸怪潮。',
    speechLines: {
      ult: '跟不上节拍的话，就退场吧！',
      noHitClear: '哼，这种程度理所当然。',
      clutchKill: '烦死了，都给我让开！',
      legendaryBuy: '这手感还算凑合。'
    }
  },
  {
    id: 'raana',
    name: '要乐奈',
    enName: 'KANAME RAANA',
    band: 'mygo',
    bandName: 'MyGO!!!!!',
    defaultUnlocked: false,
    unlockHint: '通关第 5 章「白昼镜面冰原」解锁',
    accentColor: '#4ade80',
    posterUrl: './assets/posters/heroes/raana.webp',
    posterPosition: '32% 42%',
    weaponName: '抹茶流光吉他',
    roleTags: ['翠绿弧斩', '极短闪避冷却', '高暴击游走'],
    summary: '灵动高速翠绿弧斩配随机暴击剑芒，闪避冷却比常人缩短 26%，擅长贴身穿梭。',
    statsPreview: { hp: 66, hpLabel: '92', speed: 98, speedLabel: '288', crit: 94, critLabel: '24%', range: 54, rangeLabel: '高速游击' },
    spriteAnimKey: 'raana',
    ultName: '抹茶狂想',
    ultQuote: '有趣的猎物，全都切开。',
    ultDesc: '向四周高速斩出 8 道必暴翠绿流光月牙，并短时大幅提升攻速。',
    speechLines: {
      ult: '有趣的猎物，全都切开。',
      noHitClear: '好玩。',
      clutchKill: '抹茶芭菲，还没吃呢。',
      legendaryBuy: '亮闪闪的，喜欢。'
    }
  },
  {
    id: 'uika',
    name: '三角初华',
    enName: 'MISUMI UIKA',
    band: 'ave_mujica',
    bandName: 'Ave Mujica',
    defaultUnlocked: false,
    unlockHint: '通关第 6 章「绯红齿轮钟楼塔」解锁',
    accentColor: '#fbbf24',
    posterUrl: './assets/posters/heroes/uika.webp',
    posterPosition: '36% 20%',
    weaponName: '古金星光权杖',
    roleTags: ['贯穿星矛', '十字星耀', '中远爆发'],
    summary: '中远距发射贯穿星辉光矛，第 3 击在目标处引爆金色十字星耀范围爆发。',
    statsPreview: { hp: 76, hpLabel: '100+16盾', speed: 78, speedLabel: '252', crit: 68, critLabel: '17%', range: 88, rangeLabel: '中远贯穿' },
    spriteAnimKey: 'uika',
    ultName: '黑夜星辰',
    ultQuote: '在无尽黑夜里，唯有星辉永恒。',
    ultDesc: '向四周贯射 12 道必暴古金星矛并在高威胁敌群头顶降下星耀轰炸。',
    speechLines: {
      ult: '在无尽黑夜里，唯有星辉永恒。',
      noHitClear: '愿星光一直指引前路。',
      clutchKill: '只要光还在，就不会倒下。',
      legendaryBuy: '如星辰般耀眼的秘宝。'
    }
  },
  {
    id: 'umiri',
    name: '八幡海铃',
    enName: 'YAHATA UMIRI',
    band: 'ave_mujica',
    bandName: 'Ave Mujica',
    defaultUnlocked: false,
    unlockHint: '通关第 7 章「琉璃倒悬书海殿」解锁',
    accentColor: '#2dd4bf',
    posterUrl: './assets/posters/heroes/umiri.webp',
    posterPosition: '50% 18%',
    weaponName: '苍蓝重音贝斯',
    roleTags: ['精准射线', '破甲易伤', '高额点杀'],
    summary: '发射极速精准苍蓝音波射线，命中敌人附加 5 秒「破甲易伤」（受到伤害 +20%）。',
    statsPreview: { hp: 82, hpLabel: '108+14盾', speed: 80, speedLabel: '256', crit: 78, critLabel: '20%', range: 92, rangeLabel: '远程狙击' },
    spriteAnimKey: 'umiri',
    ultName: '绝对节拍',
    ultQuote: '误差为零，精准清算。',
    ultDesc: '发射三连必暴穿透重音射线，并为全场敌人施加破甲易伤标记。',
    speechLines: {
      ult: '误差为零，精准清算。',
      noHitClear: '完全符合预期精度。',
      clutchKill: '仍在可控误差范围内。',
      legendaryBuy: '性价比极佳的配置。'
    }
  },
  {
    id: 'nyamu',
    name: '祐天寺若麦',
    enName: 'YUUTENJI NYAMU',
    band: 'ave_mujica',
    bandName: 'Ave Mujica',
    defaultUnlocked: false,
    unlockHint: '通关第 8 章「枯骨沙海与日蚀」解锁',
    accentColor: '#f472b6',
    posterUrl: './assets/posters/heroes/nyamu.webp',
    posterPosition: '54% 14%',
    weaponName: '绯粉星芒双棒',
    roleTags: ['弹射星球', '连杀暴伤', '爆红爆发'],
    summary: '挥出可弹射 2 次的绯红星光球，高连击下暴击伤害额外增幅，清潮节奏极快。',
    statsPreview: { hp: 74, hpLabel: '98+10盾', speed: 86, speedLabel: '266', crit: 72, critLabel: '18%', range: 84, rangeLabel: '中远弹射' },
    spriteAnimKey: 'nyamu',
    ultName: '全网爆红',
    ultQuote: '镜头对准我，全场高能！',
    ultDesc: '向四周抛射 10 颗巨型 4 连弹射绯红星芒球，并短时触发高能星能共鸣。',
    speechLines: {
      ult: '镜头对准我，全场高能！',
      noHitClear: '完美镜头，直接剪进集锦！',
      clutchKill: '绝地翻盘才最有看点嘛！',
      legendaryBuy: '顶级流量就该配顶级装备！'
    }
  }
]

export function getHeroMeta(id: string): HeroMeta {
  return HEROES_REGISTRY.find((h) => h.id === id) || HEROES_REGISTRY[0]
}

export function isHeroPlayableNow(id: CharId): boolean {
  return progression.isHeroUnlocked(id)
}
