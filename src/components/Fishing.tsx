import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../lib/store'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { SEA_Y } from '../lib/islandLayout'
import { fishFx, stopFishing, updateFishing, type FishPhase } from '../lib/fishing'
import { player } from '../lib/player'
import { FishModel } from './FishModel'
import { emitParticles } from './Particles'

const bobberTop = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
const bobberBottom = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
const LINE_PTS = 24
const WATER = SEA_Y + 0.02

/** 浮標、釣魚線、漣漪、水花、被拉上來的魚 */
export function Fishing() {
  const bobber = useRef<THREE.Group>(null!)
  const flying = useRef<THREE.Group>(null!)
  const ripples = useRef<THREE.Mesh[]>([])
  const rippleT = useRef([9, 9, 9])
  const ripplePos = useRef([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()])
  const nextRipple = useRef(0)
  const lastPhase = useRef<FishPhase>('off')
  const splashTimer = useRef(0)

  const line = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LINE_PTS * 3), 3))
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }))
    l.frustumCulled = false
    return l
  }, [])
  const rippleMat = useMemo(() => [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })), [])
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() }), [])

  // 離開戶外場景就收竿
  useEffect(() => () => stopFishing(), [])

  const ripple = (p: THREE.Vector3) => {
    const i = nextRipple.current++ % 3
    rippleT.current[i] = 0
    ripplePos.current[i].set(p.x, WATER + 0.01, p.z)
  }
  const splash = (p: THREE.Vector3, big: boolean) => {
    emitParticles({ kind: 'ball', position: new THREE.Vector3(p.x, WATER + 0.05, p.z), count: big ? 16 : 7, colors: ['#ffffff', '#d6f4ff', '#9fdcff'], speed: big ? 1.3 : 0.6, upward: big ? 2.6 : 1.4, gravity: 6, drag: 0.6, life: 0.9, size: big ? 0.09 : 0.06, spread: 0.12 })
    ripple(p)
  }

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = clock.elapsedTime
    updateFishing(dt)
    const fx = fishFx
    const ph = fx.phase
    const on = ph !== 'off'
    bobber.current.visible = on && ph !== 'caught'
    line.visible = on && ph !== 'caught'

    // 階段切換時的特效
    if (ph !== lastPhase.current) {
      if (ph === 'waiting') splash(fx.target, false)
      if (ph === 'bite') splash(fx.target, true)
      if (ph === 'reeling') splash(fx.target, true)
      if (ph === 'caught') {
        const p = player.pos.clone()
        p.y += 1.2
        emitParticles({ kind: 'heart', position: p, count: 8, colors: ['#ff6f9c', '#ffb3cb', '#ffd27a'], speed: 0.8, upward: 1.6, drag: 0.8, life: 1.8, size: 0.2, spread: 0.3 })
        emitParticles({ kind: 'star', position: p, count: 8, colors: ['#ffe066', '#fff4b8', '#9fdcff'], speed: 1.1, upward: 1.4, drag: 1, life: 1.4, size: 0.16, spread: 0.3, delay: 0.15 })
      }
      lastPhase.current = ph
    }

    // ---- 浮標位置 ----
    const b = bobber.current.position
    const k = fx.dur > 0 ? Math.min(1, fx.t / fx.dur) : 0
    if (ph === 'casting') {
      // 從竿尖畫一道弧線飛到海面
      b.lerpVectors(fx.tip, tmp.a.set(fx.target.x, WATER, fx.target.z), k)
      b.y += Math.sin(k * Math.PI) * 0.9
    } else if (ph === 'waiting') {
      b.set(fx.target.x, WATER + Math.sin(t * 2.2) * 0.015, fx.target.z)
    } else if (ph === 'nibble') {
      // 浮標一下一下往下沉、微微抖動
      const dip = Math.max(0, Math.sin(t * 9)) * 0.06
      b.set(fx.target.x + Math.sin(t * 31) * 0.012, WATER - dip, fx.target.z + Math.cos(t * 27) * 0.012)
      if (Math.sin(t * 9) > 0.97) ripple(fx.target)
    } else if (ph === 'bite') {
      // 整個被拉進水裡，冒出水花
      b.set(fx.target.x + Math.sin(t * 40) * 0.03, WATER - 0.1 - Math.sin(t * 20) * 0.03, fx.target.z + Math.cos(t * 37) * 0.03)
      splashTimer.current -= dt
      if (splashTimer.current <= 0) {
        splashTimer.current = 0.22
        splash(fx.target, false)
      }
    } else if (ph === 'reeling') {
      b.lerpVectors(tmp.a.set(fx.target.x, WATER, fx.target.z), fx.tip, k)
      b.y += Math.sin(k * Math.PI) * 0.6
    } else {
      // 還沒拋出去：掛在竿尖下面晃呀晃
      b.set(fx.tip.x + Math.sin(t * 1.8) * 0.04, fx.tip.y - 0.32, fx.tip.z + Math.cos(t * 1.5) * 0.03)
    }

    // ---- 釣魚線（有一點下垂） ----
    if (line.visible) {
      const pos = line.geometry.attributes.position as THREE.BufferAttribute
      const taut = ph === 'bite' || ph === 'reeling' || ph === 'nibble'
      const sag = taut ? 0.05 : ph === 'waiting' ? 0.35 : 0.05
      for (let i = 0; i < LINE_PTS; i++) {
        const s = i / (LINE_PTS - 1)
        tmp.c.lerpVectors(fx.tip, b, s)
        tmp.c.y -= Math.sin(s * Math.PI) * sag
        tmp.c.y += 0.05 * (s > 0.98 ? 1 : 0)
        pos.setXYZ(i, tmp.c.x, tmp.c.y, tmp.c.z)
      }
      pos.needsUpdate = true
    }

    // ---- 被拉上來的魚：從水面飛到手上 ----
    const showFly = ph === 'reeling' && !!fx.fish
    flying.current.visible = showFly
    if (showFly) {
      flying.current.position.lerpVectors(tmp.a.set(fx.target.x, WATER, fx.target.z), fx.hand, k)
      flying.current.position.y += Math.sin(k * Math.PI) * 1.1
      flying.current.rotation.set(0, 0, Math.sin(t * 25) * 0.4 + k * Math.PI * 2)
    }

    // ---- 漣漪 ----
    ripples.current.forEach((m, i) => {
      rippleT.current[i] += dt
      const rt = rippleT.current[i]
      const life = 1.2
      m.visible = rt < life
      if (!m.visible) return
      m.position.copy(ripplePos.current[i])
      const s = 0.12 + (rt / life) * 0.7
      m.scale.set(s, s, 1)
      rippleMat[i].opacity = 0.8 * (1 - rt / life)
    })
  })

  return (
    <group>
      <primitive object={line} />
      <group ref={bobber}>
        <mesh geometry={bobberTop} scale={0.055}>
          <meshStandardMaterial color="#ff5c7a" roughness={0.4} />
        </mesh>
        <mesh geometry={bobberBottom} scale={0.055}>
          <meshStandardMaterial color="#ffffff" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.07, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.05, 6]} />
          <meshStandardMaterial color="#ff5c7a" />
        </mesh>
      </group>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(m) => {
            if (m) ripples.current[i] = m
          }}
          rotation={[-Math.PI / 2, 0, 0]}
          material={rippleMat[i]}
          visible={false}
        >
          <ringGeometry args={[0.85, 1, 32]} />
        </mesh>
      ))}
      <group ref={flying} visible={false} scale={0.55}>
        <FishSwitch />
      </group>
    </group>
  )
}

/** 只在換魚種時重新渲染 */
function FishSwitch() {
  const phase = useApp((s) => s.fishPhase)
  const [id, setId] = useState(fishFx.fish?.id ?? 'snapper')
  useEffect(() => {
    if (phase === 'reeling' && fishFx.fish) setId(fishFx.fish.id)
  }, [phase])
  return <FishModel id={id} />
}
