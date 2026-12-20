/**
 * V4 真实引擎边界体检：直接驱动 GameController 的选牌、升级和商店流程。
 * 这里不复制候选池逻辑；所有结果都从真实控制器读取，用来抓“纯函数算得对、引擎接线却漏了”的问题。
 */
import { GameController } from '../src/game/gameController'
import { WEAPONS, isWeaponAvailableForRun } from '../src/data/weapons'
import { ALL_BOONS, GEAR_CARDS, SUPPLY_CARDS, PACT_CARDS, buildRunBoonPool } from '../src/data/items'
import { LIMITS } from '../src/data/config'
import { PICKUP_BONUS_CAP } from '../src/systems/bloodEconomy'
import { DAILY_RULES, generateDailyChallenge } from '../src/systems/dailyChallenge'

const failures: string[] = []
let checks = 0
let draftCount = 0
let optionCount = 0
const fail = (message: string) => failures.push(message)
const check = (condition: boolean, message: string) => {
  checks++
  if (!condition) fail(message)
}

// 普通局用 Math.random；固定成可复现的伪随机数，便于失败后重放。每日模式的独立随机流不在这里替换。
let randomState = 0x5eed1234
const originalRandom = Math.random
Math.random = () => {
  randomState = (randomState + 0x6d2b79f5) | 0
  let t = Math.imul(randomState ^ (randomState >>> 15), 1 | randomState)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const hooks = {
  onStateChange: () => {},
  onHudUpdate: () => {},
  onBanner: () => {},
  onOpenDraft: () => {},
  onOpenShop: () => {},
  onOpenMilestone: () => {},
  onGameOver: () => {},
  onPrewarmScene: () => {}
}

function makeController(): any {
  const c: any = new GameController(hooks)
  // Node 审计没有 WebAudio/HTMLAudio；只静音模拟层的音频副作用。
  for (const key of ['unlock', 'setBgmScene', 'updateFades', 'boon', 'vinylSlide', 'pedalClick', 'heal', 'pedalDown', 'fever', 'hurt']) {
    c.audio[key] = () => {}
  }
  c.startNewRun('anon', 'normal')
  return c
}

const weaponMap = new Map(WEAPONS.map((w) => [w.id, w]))
const gearIds = new Set(GEAR_CARDS.map((g) => g.id))
const supplyMap = new Map(SUPPLY_CARDS.map((s) => [s.id, s]))
const pactIds = new Set(PACT_CARDS.map((p) => p.id))
const poolIds = (c: any) => new Set(buildRunBoonPool(c.chapterId, c.runThemePacks).map((b) => b.id))
const boonMap = new Map(ALL_BOONS.map((b) => [b.id, b]))

// ============ 1. 真实引擎前 10 次升级三选一 ============
let seenDraft = { weaponOffer: 0, boonOffer: 0, newWeapon: 0, upgradeWeapon: 0, newBoon: 0, upgradeBoon: 0 }
const RUNS = 300
for (let run = 0; run < RUNS; run++) {
  const c = makeController()
  c.pendingLevelUps = 10
  c.openNextDraft()
  for (let pickNo = 1; pickNo <= 10; pickNo++) {
    const opts = c.draftOptions
    const where = `run=${run} pick=${pickNo}`
    check(c.state === 'draft', `${where} 应处于选牌态，实际 ${c.state}`)
    check(opts.length === 3, `${where} 应给 3 个候选，实际 ${opts.length}`)
    check(new Set(opts.map((o: any) => o.id)).size === opts.length, `${where} 同一次三选一出现重复 ID: ${opts.map((o: any) => o.id)}`)
    const ownedWeapons = c.relics.length
    const ownedBoons = Object.values(c.boons).filter((v: any) => v > 0).length
    for (const opt of opts) {
      optionCount++
      if (opt.kind === 'weapon') {
        seenDraft.weaponOffer++
        const def = weaponMap.get(opt.id)
        check(!!def, `${where} 未知武装 ${opt.id}`)
        if (!def) continue
        check(isWeaponAvailableForRun(def), `${where} 刷出了未解锁武装 ${opt.id}`)
        const cur = c.relicLevels[opt.id] || 0
        check(cur < LIMITS.MAX_WEAPON_LV, `${where} 已满级武装 ${opt.id} 仍被刷出`)
        if (cur === 0) {
          check(c.relics.length < LIMITS.MAX_RELIC_SLOTS, `${where} 武装满槽仍刷新武装 ${opt.id}`)
          check(!c.pacts.has('pact_lone_star'), `${where} 孤星独行仍刷新武装 ${opt.id}`)
        }
        check(opt.nextLv === cur + 1, `${where} ${opt.id} 下一级应为 ${cur + 1}，实际 ${opt.nextLv}`)
      } else if (opt.kind === 'boon') {
        seenDraft.boonOffer++
        const def = boonMap.get(opt.id)
        check(!!def, `${where} 未知祝福 ${opt.id}`)
        if (!def) continue
        check(poolIds(c).has(opt.id), `${where} 祝福 ${opt.id} 不在本局章节/主题卡池`)
        const cur = c.boons[opt.id] || 0
        check(cur < LIMITS.MAX_BOON_LV, `${where} Lv.10 祝福 ${opt.id} 仍被刷出`)
        if (def.maxStacks) check(cur < def.maxStacks, `${where} 达 maxStacks 的祝福 ${opt.id} 仍被刷出`)
        if (opt.id === 'regen') check(cur < LIMITS.MAX_REGEN_STACKS, `${where} 再生叠满仍被刷出`)
        if (cur === 0) check(ownedBoons < LIMITS.MAX_BOON_SLOTS, `${where} 祝福满 8 槽仍刷新祝福 ${opt.id}`)
        check(opt.nextLv === cur + 1, `${where} ${opt.id} 下一层应为 ${cur + 1}，实际 ${opt.nextLv}`)
      } else {
        check(false, `${where} 非法候选类型 ${opt.kind}`)
      }
    }
    if (opts.length === 0) break
    const chosen = opts[(run + pickNo) % opts.length]
    const beforeRelic = c.relics.find((r: any) => r.id === chosen.id)
    const beforeLv = beforeRelic?.lv || 0
    const beforeStacks = c.boons[chosen.id] || 0
    const beforeRelicCount = c.relics.length
    const beforeBoonKeys = Object.keys(c.boons).filter((k) => c.boons[k] > 0).length
    c.pickDraftOption((run + pickNo) % opts.length)
    draftCount++
    if (chosen.kind === 'weapon') {
      const after = c.relics.find((r: any) => r.id === chosen.id)
      check(!!after, `${where} 选择武装 ${chosen.id} 后未获得`)
      if (beforeLv === 0) {
        seenDraft.newWeapon++
        check(c.relics.length === beforeRelicCount + 1, `${where} 获得新武装 ${chosen.id} 数量未 +1`)
        check(after?.lv === 1, `${where} 新武装 ${chosen.id} 应为 Lv.1`)
      } else {
        seenDraft.upgradeWeapon++
        check(c.relics.length === beforeRelicCount, `${where} 升级 ${chosen.id} 不应改变武装数量`)
        check(after?.lv === Math.min(LIMITS.MAX_WEAPON_LV, beforeLv + 1), `${where} 武装 ${chosen.id} 升级结果错误`)
      }
      check(c.relics.filter((r: any) => r.id === chosen.id).length === 1, `${where} 武装 ${chosen.id} 出现重复持有记录`)
      check(c.relicLevels[chosen.id] === after?.lv, `${where} relicLevels 与 relics 不一致`)
    } else {
      const after = c.boons[chosen.id] || 0
      const keysAfter = Object.keys(c.boons).filter((k) => c.boons[k] > 0).length
      if (beforeStacks === 0) {
        seenDraft.newBoon++
        check(after === 1 && keysAfter === beforeBoonKeys + 1, `${where} 新祝福 ${chosen.id} 未正确入账`)
      } else {
        seenDraft.upgradeBoon++
        check(after === beforeStacks + 1 && keysAfter === beforeBoonKeys, `${where} 祝福 ${chosen.id} 升级结果错误`)
      }
    }
    if (pickNo < 10) {
      check(c.state === 'draft', `${where} 选择后应继续发下一张选牌`)
      check(c.draftOptions !== opts, `${where} 新一抽不应复用上一抽数组`)
    } else {
      check(c.state === 'playing', `${where} 第 10 次选择后应回到战斗/整备态`)
      check(c.pendingLevelUps === 0, `${where} 10 次选牌后待升级次数应为 0，实际 ${c.pendingLevelUps}`)
    }
  }
}
for (const key of Object.keys(seenDraft)) check((seenDraft as any)[key] > 0, `真实抽牌覆盖不足：${key} 样本为 0`)
console.log(`真实引擎抽牌：${RUNS} 轮 × 10 抽 = ${draftCount} 次选择，检查 ${optionCount} 个候选`, seenDraft)

// ============ 2. 武装 6 槽上限 / Lv.8 封顶 ============
{
  const c = makeController()
  let added = 0
  for (const w of WEAPONS) {
    if (added >= LIMITS.MAX_RELIC_SLOTS) break
    if (!isWeaponAvailableForRun(w)) continue
    c.addOrUpgradeWeapon(w.id)
    added++
  }
  check(c.relics.length === LIMITS.MAX_RELIC_SLOTS, `6 槽边界：填满后应有 6 把武装，实际 ${c.relics.length}`)
  check(new Set(c.relics.map((r: any) => r.id)).size === LIMITS.MAX_RELIC_SLOTS, '6 槽边界：持有武装出现重复 ID')
  const offeredAtSix = c.rollDraftOptionsRaw(undefined, 500, 'any')
  const illegalNew = offeredAtSix.filter((o: any) => o.kind === 'weapon' && !c.relicLevels[o.id])
  check(illegalNew.length === 0, `武装满槽仍出现新武装候选：${illegalNew.map((o: any) => o.id).join(',')}`)
  check(offeredAtSix.some((o: any) => o.kind === 'weapon'), '武装满槽但未满级时仍应允许刷出升级候选')
  for (let i = 0; i < LIMITS.MAX_RELIC_SLOTS; i++) {
    const id = c.relics[i].id
    for (let l = 1; l < LIMITS.MAX_WEAPON_LV; l++) c.addOrUpgradeWeapon(id)
  }
  check(c.relics.every((r: any) => r.lv === LIMITS.MAX_WEAPON_LV), '武装不应超过 Lv.8')
  const offeredAtMax = c.rollDraftOptionsRaw(undefined, 500, 'any')
  check(!offeredAtMax.some((o: any) => o.kind === 'weapon'), '全武装 Lv.8 后仍出现武装候选')
  c.addOrUpgradeWeapon(c.relics[0].id)
  check(c.relics[0].lv === LIMITS.MAX_WEAPON_LV && c.relics.length === LIMITS.MAX_RELIC_SLOTS, '已满级后再加点不应超 Lv.8 或新增槽位')
}

// ============ 3. 祝福 8 槽上限 / 等级与全局属性封顶 ============
{
  const c = makeController()
  const pool = buildRunBoonPool(c.chapterId, c.runThemePacks)
  for (const b of pool) {
    if (Object.values(c.boons).filter((v: any) => v > 0).length >= LIMITS.MAX_BOON_SLOTS) break
    c.applyBoon(b.id)
  }
  check(Object.values(c.boons).filter((v: any) => v > 0).length === LIMITS.MAX_BOON_SLOTS, '祝福 8 槽边界：未能填满 8 个有效祝福')
  const offeredAtEight = c.rollDraftOptionsRaw(undefined, 500, 'boon')
  check(offeredAtEight.every((o: any) => (c.boons[o.id] || 0) > 0), `祝福满 8 槽仍出现新祝福：${offeredAtEight.filter((o: any) => !(c.boons[o.id] > 0)).map((o: any) => o.id)}`)
  check(offeredAtEight.length > 0, '祝福满槽但未满级时应仍有升级候选')
  for (const id of Object.keys(c.boons)) c.boons[id] = LIMITS.MAX_BOON_LV
  const offeredAtLvTen = c.rollDraftOptionsRaw(undefined, 500, 'boon')
  check(offeredAtLvTen.length === 0, `祝福全部 Lv.10 后仍出现候选：${offeredAtLvTen.map((o: any) => o.id)}`)
  c.applyBoon(Object.keys(c.boons)[0])
  check(c.boons[Object.keys(c.boons)[0]] === LIMITS.MAX_BOON_LV, '已满 Lv.10 再应用祝福不应超级')

  const d = makeController()
  d.boons = {
    pickup: 9,
    ch_tide_gather: 9,
    regen: LIMITS.MAX_REGEN_STACKS,
    weapon_size: 9,
    titan_scale: 9,
    b_titan_scale: 9,
    weapon_cd: 9,
    ch_neon_cd: 9,
    ch_corridor_pace: 9,
    b_heavy_frame: 9
  }
  d.gearBonuses.pickupRange = 9999
  d.gearBonuses.weaponSizeBonus = 9999
  d.gearBonuses.weaponCdBonus = 9999
  d.player.maxHp = 99999
  d.player.anonOverclockTimer = 1
  d.dailyRuleId = 'overdrive'
  d.runThemePacks = ['terrain', 'blood']
  const pool2 = poolIds(d)
  const cappedIds = ['pickup', 'ch_tide_gather', 'regen', 'weapon_size', 'titan_scale', 'b_titan_scale', 'weapon_cd', 'ch_neon_cd', 'ch_corridor_pace', 'b_heavy_frame'].filter((id) => pool2.has(id))
  check(cappedIds.length >= 6, `全局封顶审计池覆盖不足：${cappedIds.join(',')}`)
  const offeredAtCaps = d.rollDraftOptionsRaw(undefined, 500, 'boon')
  const leaked = offeredAtCaps.filter((o: any) => cappedIds.includes(o.id)).map((o: any) => o.id)
  console.log(`封顶现场：实际拾取范围 ${d.getPickupRange()}，原始附加 ${d.gearBonuses.pickupRange}，溢出候选 ${leaked.join(',') || '无'}`)
  check(leaked.length === 0, `已达全局属性上限的祝福仍被真实引擎刷出：${leaked.join(',')}`)
  console.log(`真实引擎祝福上限：池内可测封顶项 ${cappedIds.length} 个；满槽候选 ${offeredAtEight.length} 个`)
  check(PICKUP_BONUS_CAP === 0.4, '拾取范围封顶常量被意外改动')
}

// ============ 4. 真实商店：4 格满载、去重、合法池、稀有度分布 ============
{
  const c = makeController()
  c.state = 'shop'
  const kindCount: Record<string, number> = { weapon: 0, gear: 0, supply: 0, pact: 0 }
  const rarityCount: Record<string, number> = { rare: 0, epic: 0, legendary: 0 }
  const idSeen = new Set<string>()
  const SHOP_STAGES = [1, 3, 5, 8, 12, 15, 20]
  const SHOPS_PER_STAGE = 500
  let shopSlots = 0
  for (const stage of SHOP_STAGES) {
    for (let n = 0; n < SHOPS_PER_STAGE; n++) {
      c.stageNum = stage
      c.shopRefreshCount = n % 9
      c.isPactShop = false
      c.shopLockedMemory = [null, null, null, null]
      c.shopItems = []
      c.rollShopItemsRaw(false)
      const items = c.shopItems
      const where = `商店 stage=${stage} roll=${n}`
      check(items.length === 4, `${where} 应 4 格，实际 ${items.length}`)
      const nonNull = items.filter(Boolean)
      check(nonNull.length === 4, `${where} 出现空槽`)
      check(new Set(nonNull.map((it: any) => it.id)).size === nonNull.length, `${where} 出现重复商品：${nonNull.map((it: any) => it.id)}`)
      let heals = 0
      for (const it of nonNull) {
        shopSlots++
        idSeen.add(it.id)
        kindCount[it.kind] = (kindCount[it.kind] || 0) + 1
        check(Number.isFinite(it.price) && it.price >= 0, `${where} 商品 ${it.id} 价格非法 ${it.price}`)
        check(!it.sold && !it.locked, `${where} 新刷商品 ${it.id} 不应 sold/locked`)
        if (it.kind === 'weapon') {
          const def = weaponMap.get(it.id)
          check(!!def, `${where} 未知武装商品 ${it.id}`)
          if (!def) continue
          rarityCount[def.rarity] = (rarityCount[def.rarity] || 0) + 1
          check(isWeaponAvailableForRun(def), `${where} 未解锁武装 ${it.id} 进入商店`)
          const cur = c.relicLevels[it.id] || 0
          check(cur < LIMITS.MAX_WEAPON_LV, `${where} 已满级武装 ${it.id} 进店`)
          if (cur === 0) check(c.relics.length < LIMITS.MAX_RELIC_SLOTS && !c.pacts.has('pact_lone_star'), `${where} 满槽仍刷新武装 ${it.id}`)
          check(it.tier === (def.rarity === 'legendary' ? 'gold' : def.rarity === 'epic' ? 'purple' : 'blue'), `${where} 武装 ${it.id} 品阶错配`)
        } else if (it.kind === 'gear') {
          check(gearIds.has(it.id), `${where} 未知器材 ${it.id}`)
          check(it.stat === GEAR_CARDS.find((g) => g.id === it.id)?.stat, `${where} 器材 ${it.id} 属性错配`)
        } else if (it.kind === 'supply') {
          const def = supplyMap.get(it.id)
          check(!!def, `${where} 未知补给 ${it.id}`)
          if (def && (def.kind === 'heal' || def.kind === 'fullheal')) heals++
        } else {
          check(false, `${where} 普通店出现非法商品类型 ${it.kind}`)
        }
      }
      check(heals <= 1, `${where} 同店刷出 ${heals} 件回血补给`)
    }
  }
  for (const k of ['weapon', 'gear', 'supply']) check((kindCount[k] || 0) > 0, `真实商店未覆盖商品类型 ${k}`)
  check((kindCount.pact || 0) === 0, '普通裂隙商店不应出现异界契约')
  for (const r of ['rare', 'epic', 'legendary']) check((rarityCount[r] || 0) > 0, `真实商店未覆盖武装稀有度 ${r}`)
  check((rarityCount.rare || 0) > (rarityCount.legendary || 0), '前中期加权下稀有武装应多于传奇武装')
  console.log(`真实商店：${SHOP_STAGES.length} 个关卡 × ${SHOPS_PER_STAGE} 次 = ${shopSlots} 个货架格`, kindCount, '武装稀有度', rarityCount, '独立商品', idSeen.size)

  // 异界代价商铺：至少 2 张契约／赌狗卡，且 4 格仍不空置、不重复。
  const p = makeController()
  p.state = 'shop'
  let pactShops = 0
  for (let n = 0; n < 400; n++) {
    p.stageNum = 5 + (n % 4)
    p.shopRefreshCount = n % 5
    p.isPactShop = true
    p.shopLockedMemory = [null, null, null, null]
    p.shopItems = []
    p.rollShopItemsRaw(false)
    const items = p.shopItems
    check(items.length === 4 && items.every(Boolean), `异界商店 roll=${n} 存在空槽`)
    check(new Set(items.map((it: any) => it.id)).size === items.length, `异界商店 roll=${n} 重复商品`)
    const pacts = items.filter((it: any) => it && it.kind === 'pact')
    check(pacts.length >= 2, `异界商店 roll=${n} 契约不足 2 张，实际 ${pacts.length}`)
    check(pacts.every((it: any) => pactIds.has(it.id) && it.pactDownside), `异界商店 roll=${n} 契约数据不合法`)
    pactShops++
  }
  console.log(`真实异界商店：${pactShops} 次刷新，每次契约 ≥ 2 且 4 格满载`)
}

// ============ 5. 刷新、锁店、购买状态边界 ============
{
  const c = makeController()
  c.state = 'shop'
  c.gold = 100000
  c.stageNum = 3
  c.isPactShop = false
  c.shopLockedMemory = [null, null, null, null]
  c.shopItems = []
  c.rollShopItemsRaw(false)
  const first = c.shopItems[0]
  c.toggleShopLock(0)
  check(c.shopItems[0].locked === true, '锁店：点击锁定后商品应 locked')
  const beforeGold = c.gold
  const beforeCount = c.shopRefreshCount
  check(c.refreshShop() === true, '锁店：金币足够时刷新应成功')
  check(c.shopItems[0]?.id === first.id && c.shopItems[0]?.locked === true, `锁店：刷新后锁定商品未保留（${first.id} → ${c.shopItems[0]?.id}）`)
  check(c.gold < beforeGold && c.shopRefreshCount === beforeCount + 1, '锁店：刷新未正确扣金币或累计刷新次数')
  check(c.shopItems.length === 4 && c.shopItems.every(Boolean), '锁店刷新后货架不满载')
  check(new Set(c.shopItems.map((it: any) => it?.id)).size === 4, '锁店刷新后出现重复商品')

  // 刷新后重复购买 / 金币不足均不得再次入账。
  const target = c.shopItems.find((it: any) => it && !it.locked)
  check(!!target, '购买回归：缺少可购买测试商品')
  if (target) {
    c.gold = target.price
    const idx = c.shopItems.indexOf(target)
    const before = JSON.stringify({ relics: c.relics, boons: c.boons, gear: c.gearBonuses })
    check(c.buyShopItem(idx) === true, `购买回归：金币恰好够时 ${target.name} 应可购买`)
    check(c.gold === 0 && target.sold === true, '购买回归：扣款或 sold 标记错误')
    const after = JSON.stringify({ relics: c.relics, boons: c.boons, gear: c.gearBonuses })
    check(c.buyShopItem(idx) === false, '购买回归：同一商品不得重复购买')
    check(c.gold === 0 && JSON.stringify({ relics: c.relics, boons: c.boons, gear: c.gearBonuses }) === after, '购买回归：重复购买不应改状态')
    check(before !== undefined, '购买回归：before snapshot should exist')
  }
  const poor = makeController()
  poor.state = 'shop'
  poor.stageNum = 3
  poor.gold = 0
  poor.isPactShop = false
  poor.shopLockedMemory = [null, null, null, null]
  poor.rollShopItemsRaw(false)
  const offer = poor.shopItems.find((it: any) => it.price > 0)
  check(!!offer, '购买回归：缺少非零价商品')
  if (offer) {
    const idx = poor.shopItems.indexOf(offer)
    check(poor.buyShopItem(idx) === false && offer.sold === false, '购买回归：金币不足仍可购买')
  }

  // 每日法则「孤注一掷」：本店首刷免费，第二刷恢复收费且余额不足时拒绝。
  const free = makeController()
  free.dailyRuleId = 'all_in'
  free.state = 'shop'
  free.gold = 0
  free.shopRefreshCount = 0
  free.isPactShop = false
  free.shopLockedMemory = [null, null, null, null]
  free.rollShopItemsRaw(false)
  check(free.getShopRefreshCost() === 0, '孤注一掷：首刷费用应为 0')
  check(free.refreshShop() === true, '孤注一掷：0 金币也应能免费首刷')
  check(free.gold === 0 && free.shopRefreshCount === 1, '孤注一掷：免费首刷不应扣金币')
  check(free.getShopRefreshCost() > 0, '孤注一掷：第二刷应恢复收费')
  check(free.refreshShop() === false && free.shopRefreshCount === 1, '孤注一掷：余额不足时第二刷应被拒绝')
  console.log('真实商店成交/拒绝/锁店/孤注一掷首刷免费：通过')
}

// ============ 6. 每日 12 法则：直接让真实 GameController 开局，检查效果不是摆设 ============
{
  const dailyBase = generateDailyChallenge('2026-12-20')
  const makeDaily = (ruleId: string, kind: 'official' | 'practice' = 'official'): any => {
    const c: any = makeController()
    const rule = DAILY_RULES.find((r) => r.id === ruleId)
    check(!!rule, `法则表缺少 ${ruleId}`)
    c.startDailyChallenge({ ...dailyBase, charId: 'anon', chapterId: 'stage_01_starlight_corridor', rule: rule! }, kind)
    return c
  }
  const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps
  const normal = makeController()
  const baseHp = normal.player.maxHp
  const baseGold = normal.gold
  const baseShield = normal.player.shield
  const baseCrit = normal.getCritChance()
  const baseRate = normal.getWeaponRateMul()
  const baseScale = normal.getCurrentScales()

  const redMarket = makeDaily('red_market')
  check(redMarket.gold === baseGold + 80, `赤红秘商：开局应多 80 金币，实际 ${baseGold}→${redMarket.gold}`)
  check(redMarket.daily.rule.id === 'red_market' && redMarket.dailyAttemptKind === 'official', '赤红秘商：每日上下文或首战身份未写入控制器')

  const bloodTrial = makeDaily('blood_trial')
  check(bloodTrial.player.maxHp === baseHp + 80, `血牛试炼：最大生命应 +80，实际 ${baseHp}→${bloodTrial.player.maxHp}`)
  check(bloodTrial.relics.some((r: any) => r.id === 'vital_thorns' && r.lv === 1), '血牛试炼：开局未自带血晶荆棘环 Lv.1')

  const overdrive = makeDaily('overdrive')
  check(near(overdrive.getWeaponRateMul() / baseRate, 1.25), '全员超频：武装触发倍率应 ×1.25')
  check(near(overdrive.getCurrentScales().spdScale / baseScale.spdScale, 1.15), '全员超频：敌怪移速应 ×1.15')

  const frenzy = makeDaily('frenzy')
  check(near(frenzy.getCritChance() - baseCrit, 0.20), `暴击盛宴：初始暴击率应 +20%，实际 ${baseCrit}→${frenzy.getCritChance()}`)
  check(near(frenzy.getCurrentScales().hpScale / baseScale.hpScale, 1.30), '暴击盛宴：敌怪生命倍率应 ×1.30')
  check(frenzy.player.maxHp === baseHp, `暴击盛宴：不应额外增加玩家最大生命（${baseHp}→${frenzy.player.maxHp}）`)

  const starblade = makeDaily('starblade')
  check(starblade.relics.some((r: any) => r.id === 'thrown_blade' && r.lv === 1), '极速星刃：开局未自带投掷星剑 Lv.1')
  check(starblade.getMaxBoonSlots() === 6 && starblade.getMaxWeaponSlots() === LIMITS.MAX_RELIC_SLOTS, `极速星刃：祝福槽应压缩为 6，实际 ${starblade.getMaxBoonSlots()}`)

  const allIn = makeDaily('all_in')
  check(allIn.pacts.has('pact_fate_dice'), '孤注一掷：开局未携带命运骰子契约')
  check(allIn.getShopRefreshCost() === 0, '孤注一掷：真实每日开局首刷费用应为 0')

  const shield = makeDaily('shield_bastion')
  const expectedShield = Math.min(Math.round(shield.player.maxHp * 0.50), Math.max(baseShield, Math.round(shield.player.maxHp * 0.40)))
  check(shield.player.shield === expectedShield, `护盾壁垒：开局护盾应至少为最大生命 40%，期望 ${expectedShield}，实际 ${shield.player.shield}`)
  const dropProbe = (c: any): number => {
    const saved = Math.random
    try {
      Math.random = () => 0.0001
      const e = c.spawnEnemyAt('bat', c.player.x + 80, c.player.y, false, true, true)
      if (e) c.onEnemyKilled(e)
      return c.pickups.filter((pk: any) => pk.type === 'heart').length
    } finally {
      Math.random = saved
    }
  }
  const normalHearts = dropProbe(makeController())
  const shieldHearts = dropProbe(shield)
  check(normalHearts > 0, '护盾壁垒：对照组普通局应能掉出血包')
  check(shieldHearts === 0, `护盾壁垒：场上仍掉落了 ${shieldHearts} 个血包`)

  const elite = makeDaily('double_elite')
  normal.stageNum = 5
  elite.stageNum = 5
  const eliteRate = (c: any): number => {
    const saved = Math.random
    let hits = 0
    try {
      for (let i = 0; i < 2000; i++) {
        const roll = i / 2000
        Math.random = () => roll
        // 显式注入探针流：每日模式必须走自己的种子流，不能再靠替换 Math.random 测概率。
        if (c.rollIsElite('slime', false, { next: () => roll })) hits++
      }
      return hits / 2000
    } finally {
      Math.random = saved
    }
  }
  const normalEliteRate = eliteRate(normal)
  const dailyEliteRate = eliteRate(elite)
  check(normalEliteRate > 0 && Math.abs(dailyEliteRate / normalEliteRate - 2) < 0.03, `双倍精英：精英出生概率应翻倍，实际 ${normalEliteRate}→${dailyEliteRate}`)

  const horde = makeDaily('horde_pressure')
  check(normal.stageTimer > 65 && horde.stageTimer === 65, `高压尸潮：关卡时间应缩至65秒（${normal.stageTimer}→${horde.stageTimer}）`)

  const minimalist = makeDaily('minimalist')
  check(minimalist.getMaxWeaponSlots() === 4 && normal.getMaxWeaponSlots() === LIMITS.MAX_RELIC_SLOTS, '极简构筑：武装槽应压缩为 4 件')
  // 实战店价：用真实商店反复抽到「已持武装升级」，验证 30% 折扣确实发生在结算价上。
  const firstWeapon = WEAPONS[0]
  const priceOfUpgrade = (c: any): number[] => {
    c.addOrUpgradeWeapon(firstWeapon.id)
    c.addOrUpgradeWeapon(firstWeapon.id)
    c.state = 'shop'
    c.gold = 100000
    c.isPactShop = false
    c.shopRefreshCount = 0
    c.shopLockedMemory = [null, null, null, null]
    c.shopItems = []
    const prices: number[] = []
    for (let n = 0; n < 600; n++) {
      c.rollShopItemsRaw(false)
      for (const it of c.shopItems) if (it && it.kind === 'weapon' && it.id === firstWeapon.id && it.catLabel !== '新武装') prices.push(it.price)
    }
    return prices
  }
  const normalUpgradePrices = priceOfUpgrade(makeController())
  const dailyUpgradePrices = priceOfUpgrade(minimalist)
  check(normalUpgradePrices.length > 0 && dailyUpgradePrices.length > 0, '极简构筑：真实商店未抽到可比较的已持武装升级')
  if (normalUpgradePrices.length > 0 && dailyUpgradePrices.length > 0) {
    const normalAvg = normalUpgradePrices.reduce((a, b) => a + b, 0) / normalUpgradePrices.length
    const dailyAvg = dailyUpgradePrices.reduce((a, b) => a + b, 0) / dailyUpgradePrices.length
    check(Math.abs(dailyAvg / normalAvg - 0.70) < 0.02, `极简构筑：已持武装升级价应约 -30%，实际均价 ${normalAvg.toFixed(1)}→${dailyAvg.toFixed(1)}`)
  }

  const bossHunt = makeDaily('boss_hunt')
  const normal5 = makeController(); normal5.enterStage(5)
  const bossHunt5: any = makeDaily('boss_hunt'); bossHunt5.enterStage(5); bossHunt5.stageNum = 5; normal5.stageNum = 5
  check(bossHunt5.stageDef.bossType === 'midboss' && bossHunt5.stageDef.name.includes('强化首领'), `首领围猎：第5关应强化为首领，实际 bossType=${bossHunt5.stageDef.bossType}`)
  const nb = normal5.spawnEnemyAt('boss', 400, 400, true, false, true)
  const db = bossHunt5.spawnEnemyAt('boss', 400, 400, true, false, true)
  check(!!nb && !!db && Math.abs(db.hp / nb.hp - 1.35) < 0.02, `首领围猎：首领生命应 ×1.35，实际 ${nb?.hp}→${db?.hp}`)
  check(!!nb && !!db && db.gold === nb.gold * 2, `首领围猎：首领金币赏金应翻倍，实际 ${nb?.gold}→${db?.gold}`)
  const nh = normal5.spawnEnemyAt('boss', 400, 400, true, false, true)
  const dh = bossHunt5.spawnEnemyAt('boss', 400, 400, true, false, true)
  if (nh && dh) check(Math.abs(dh.hp / nh.hp - 1.35) < 0.02, `首领围猎：首个按第5关模板生成的 Boss 也应 ×1.35，实际 ${nh.hp}→${dh.hp}`)

  const outpost = makeDaily('endless_outpost')
  check(outpost.endlessBossTimer === 60 && normal.endlessBossTimer === 45, `无尽前哨：首轮空降倒计时应为60秒（普通${normal.endlessBossTimer}→${outpost.endlessBossTimer}）`)
  check(near(outpost.getDmgMul() / normal.getDmgMul(), 1.20), '无尽前哨：全队伤害应额外 ×1.20')
  console.log('每日 12 法则真实开局断言：通过（含商店折扣、首领倍率、护盾壁垒零血包）')
}
Math.random = originalRandom

if (failures.length > 0) {
  console.error(`ENGINE AUDIT FAILED · ${failures.length} 项失败 / ${checks} 项检查`)
  for (const line of failures.slice(0, 80)) console.error(' - ' + line)
  process.exitCode = 1
} else {
  console.log(`ENGINE AUDIT PASS · ${checks} 项断言 · 真实 GameController 选牌/升级/商店边界`)
}
