import { Container, Graphics, Text } from 'pixi.js'
import { WORLD } from '../data/config'
import { CHARS } from '../data/characters'
import { weaponSizeScale } from '../data/weapons'
import type { RenderSnapshot } from '../render/webglEngine'
import type { DebugState } from './debugState'

/**
 * 独立挂载在 PixiJS 世界顶层的调试判定与木桩显示层。
 * 当所有线框选项关闭且无测试木桩时立即早退，零性能开销。
 */
export class DebugOverlay {
  readonly container = new Container()
  private gfx = new Graphics()
  private dummyLabel: Text

  constructor() {
    this.dummyLabel = new Text({
      text: '',
      style: {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: 13,
        fontWeight: '900',
        fill: 0xfef08a,
        stroke: { color: 0x09090b, width: 3.5 },
        align: 'center'
      }
    })
    this.dummyLabel.anchor.set(0.5, 1)
    this.dummyLabel.visible = false

    this.container.addChild(this.gfx, this.dummyLabel)
    this.container.visible = false
  }

  render(snap: RenderSnapshot, state: DebugState, pickupRange: number): void {
    const dummy = snap.enemies.find((e) => e.isDummy) || null
    const anyOverlay = state.hasAnyOverlayEnabled()

    if (!anyOverlay && !dummy) {
      if (this.container.visible) {
        this.gfx.clear()
        this.dummyLabel.visible = false
        this.container.visible = false
      }
      return
    }

    this.container.visible = true
    const g = this.gfx
    g.clear()

    // 测试木桩专属标识与头顶 3 秒实测秒伤 / 最高暴击读数
    if (dummy) {
      const m = state.getMetrics()
      g.circle(dummy.x, dummy.y, dummy.r + 6).stroke({ color: 0xfde047, width: 2.5, alpha: 0.9 })
      g.rect(dummy.x - 14, dummy.y - 24, 28, 42).fill({ color: 0x78350f, alpha: 0.7 }).stroke({ color: 0xfbbf24, width: 2.5 })
      g.moveTo(dummy.x - 20, dummy.y - 8).lineTo(dummy.x + 20, dummy.y - 8).stroke({ color: 0xfde047, width: 4 })
      this.dummyLabel.visible = true
      this.dummyLabel.position.set(dummy.x, dummy.y - dummy.r - 22)
      this.dummyLabel.text = `测试木桩\n近3秒秒伤: ${m.dummyDps3s} | 最高暴击: ${m.dummyMaxCrit}`
    } else {
      this.dummyLabel.visible = false
    }

    if (!anyOverlay) return

    const ov = state.overlay
    const p = snap.player

    // 1. 场外刷怪边界线 + 实际可移动舞台边框
    if (ov.showSpawnBoundary) {
      g.rect(WORLD.PLAY_MIN_X, WORLD.PLAY_MIN_Y, WORLD.PLAY_W, WORLD.PLAY_H)
        .stroke({ color: 0x22c55e, width: 2.5, alpha: 0.9 })
      g.rect(WORLD.PLAY_MIN_X - 28, WORLD.PLAY_MIN_Y - 28, WORLD.PLAY_W + 56, WORLD.PLAY_H + 56)
        .stroke({ color: 0xf59e0b, width: 1.8, alpha: 0.75 })
      g.rect(WORLD.PLAY_MIN_X - 76, WORLD.PLAY_MIN_Y - 76, WORLD.PLAY_W + 152, WORLD.PLAY_H + 152)
        .stroke({ color: 0xff1755, width: 2, alpha: 0.75 })
    }

    // 2. 拾取范围圈
    if (ov.showPickupRange && p) {
      g.circle(p.x, p.y, pickupRange).stroke({ color: 0xfde047, width: 2, alpha: 0.85 })
      g.circle(p.x, p.y, 24).stroke({ color: 0x4ade80, width: 1.5, alpha: 0.75 })
    }

    // 3. 角色、怪物、音箱与立柱碰撞判定圆/框
    if (ov.showHitboxes) {
      for (const pil of snap.pillars) {
        g.rect(pil.x, pil.y, pil.w, pil.h).stroke({ color: 0x94a3b8, width: 2, alpha: 0.85 })
      }
      for (const sp of snap.speakers) {
        g.circle(sp.x, sp.y, sp.r).stroke({ color: 0xf59e0b, width: 2, alpha: 0.9 })
      }
      if (p) {
        g.circle(p.x, p.y, 15).stroke({ color: 0x38bdf8, width: 2.4, alpha: 0.95 })
      }
      for (const e of snap.enemies) {
        const col = e.isDummy ? 0xfde047 : e.type === 'boss' || e.type === 'midboss' ? 0xff1755 : e.isElite ? 0xe879f9 : 0x4ade80
        g.circle(e.x, e.y, e.r).stroke({ color: col, width: 1.8, alpha: 0.9 })
      }
    }

    // 4. 攻击 / 挥砍 / 箭矢 / 武装判定框
    if (ov.showAttackBoxes) {
      if (p) {
        const ch = CHARS[p.charId]
        const autoR = ch.autoRange * (p.charId === 'anon' ? snap.reachMul : 1)
        g.circle(p.x, p.y, autoR).stroke({ color: 0x38bdf8, width: 1.2, alpha: 0.45 })

        // 混响力场判定圈
        const revLv = snap.relicLevels.reverb_pedal || 0
        if (revLv > 0) {
          g.circle(p.x, p.y, 98 * weaponSizeScale(revLv) * snap.reachMul).stroke({ color: 0xc084fc, width: 1.6, alpha: 0.75 })
        }
        // 星形拨片与黑胶唱片碰撞圆
        const pickLv = snap.relicLevels.pick_star || 0
        if (pickLv > 0) {
          const cnt = pickLv >= 5 ? 6 : 1 + pickLv
          const rad = 56 + pickLv * 9
          const spd = 3.6 + pickLv * 0.48
          const hitR = 14 * weaponSizeScale(pickLv)
          for (let i = 0; i < cnt; i++) {
            const a = snap.elapsed * spd + (Math.PI * 2 * i) / cnt
            g.circle(p.x + Math.cos(a) * rad, p.y + Math.sin(a) * rad, hitR).stroke({ color: 0xfbbf24, width: 1.5, alpha: 0.85 })
          }
        }
        const vinLv = snap.relicLevels.haruhikage_score || 0
        if (vinLv > 0) {
          const cnt = vinLv >= 5 ? 4 : vinLv >= 4 ? 3 : vinLv >= 2 ? 2 : 1
          const rad = 104 + vinLv * 11
          const spd = -(2.45 + vinLv * 0.34)
          const hitR = 21 * weaponSizeScale(vinLv)
          for (let i = 0; i < cnt; i++) {
            const a = snap.elapsed * spd + (Math.PI * 2 * i) / cnt
            g.circle(p.x + Math.cos(a) * rad, p.y + Math.sin(a) * rad, hitR).stroke({ color: 0xf59e0b, width: 1.6, alpha: 0.85 })
          }
        }
      }

      // 挥砍扇形判定区
      for (const s of snap.slashes) {
        const a0 = s.ang - s.arcHalf
        const a1 = s.ang + s.arcHalf
        g.moveTo(s.x, s.y)
          .lineTo(s.x + Math.cos(a0) * s.reach, s.y + Math.sin(a0) * s.reach)
          .arc(s.x, s.y, s.reach, a0, a1)
          .lineTo(s.x, s.y)
          .stroke({ color: 0xff4d8d, width: 2, alpha: 0.9 })
      }
      // 弹道碰撞圆
      for (const pr of snap.projectiles) {
        g.circle(pr.x, pr.y, pr.r).stroke({ color: pr.fromPlayer ? 0x22c55e : 0xff1755, width: 1.8, alpha: 0.9 })
      }
      // 聚光灯/琴键/激光范围
      for (const sl of snap.spotlights) g.circle(sl.x, sl.y, sl.r).stroke({ color: 0xf472b6, width: 1.5, alpha: 0.75 })
      for (const pz of snap.pianoZones) g.circle(pz.x, pz.y, pz.r).stroke({ color: 0x38bdf8, width: 1.6, alpha: 0.8 })
      for (const bm of snap.laserBeams) g.circle(bm.x, bm.y, bm.r).stroke({ color: 0xfbbf24, width: 1.6, alpha: 0.8 })
    }

    // 5. 精灵脚底锚点红叉
    if (ov.showAnchors) {
      const drawCross = (ax: number, ay: number) => {
        g.moveTo(ax - 6, ay - 6).lineTo(ax + 6, ay + 6)
          .moveTo(ax + 6, ay - 6).lineTo(ax - 6, ay + 6)
          .stroke({ color: 0xff1755, width: 2.2, alpha: 0.95 })
      }
      if (p) drawCross(p.x, p.y + 18)
      for (const e of snap.enemies) {
        drawCross(e.x, e.y + e.r * 0.78)
      }
    }
  }
}
