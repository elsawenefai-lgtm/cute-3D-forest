import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { sceneState } from '../lib/state'

/* ------------------------------------------------------------------ */
/*  一次性粒子爆發（愛心、星星、葉子、果實）                             */
/* ------------------------------------------------------------------ */

export type ParticleKind = 'heart' | 'star' | 'leaf' | 'ball' | 'z'

export interface EmitOptions {
  kind: ParticleKind
  position: THREE.Vector3
  count?: number
  colors?: string[]
  /** 水平速度 */
  speed?: number
  /** 向上初速 */
  upward?: number
  gravity?: number
  drag?: number
  life?: number
  size?: number
  spread?: number
  delay?: number
  /** 落地高度（果實會彈一下） */
  floor?: number
  /** 左右飄動（葉子） */
  sway?: number
}

const incoming: EmitOptions[] = []

/** 從任何元件呼叫，在世界座標噴出粒子 */
export function emitParticles(o: EmitOptions) {
  incoming.push({ ...o, position: o.position.clone() })
}

interface Particle {
  active: boolean
  pos: THREE.Vector3
  vel: THREE.Vector3
  age: number
  life: number
  size: number
  rot: number
  spin: number
  gravity: number
  drag: number
  floor: number
  sway: number
  seed: number
}

const POOL = 90
const KINDS: ParticleKind[] = ['heart', 'star', 'leaf', 'ball', 'z']

function heartGeometry() {
  const s = new THREE.Shape()
  s.moveTo(0.25, 0.25)
  s.bezierCurveTo(0.25, 0.25, 0.2, 0, 0, 0)
  s.bezierCurveTo(-0.3, 0, -0.3, 0.35, -0.3, 0.35)
  s.bezierCurveTo(-0.3, 0.55, -0.1, 0.77, 0.25, 0.95)
  s.bezierCurveTo(0.6, 0.77, 0.8, 0.55, 0.8, 0.35)
  s.bezierCurveTo(0.8, 0.35, 0.8, 0, 0.5, 0)
  s.bezierCurveTo(0.35, 0, 0.25, 0.25, 0.25, 0.25)
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
    curveSegments: 8,
  })
  g.center()
  g.rotateZ(Math.PI)
  g.scale(0.95, 0.95, 0.95)
  return g
}

function starGeometry() {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.5 : 0.22
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 1,
  })
  g.center()
  return g
}

function zGeometry() {
  const s = new THREE.Shape()
  s.moveTo(-0.4, 0.5)
  s.lineTo(0.4, 0.5)
  s.lineTo(0.4, 0.32)
  s.lineTo(-0.12, -0.32)
  s.lineTo(0.42, -0.32)
  s.lineTo(0.42, -0.5)
  s.lineTo(-0.42, -0.5)
  s.lineTo(-0.42, -0.32)
  s.lineTo(0.1, 0.32)
  s.lineTo(-0.4, 0.32)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 1 })
  g.center()
  return g
}

function leafGeometry() {
  const g = new THREE.OctahedronGeometry(0.5, 0)
  g.scale(0.55, 0.12, 1)
  return g
}

export function Particles() {
  const camera = useThree((s) => s.camera)
  const meshes = useRef<Record<ParticleKind, THREE.InstancedMesh | null>>({
    heart: null,
    star: null,
    leaf: null,
    ball: null,
    z: null,
  })

  const pools = useMemo(() => {
    const make = (): Particle[] =>
      Array.from({ length: POOL }, () => ({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 1,
        size: 1,
        rot: 0,
        spin: 0,
        gravity: 0,
        drag: 0,
        floor: -Infinity,
        sway: 0,
        seed: 0,
      }))
    return { heart: make(), star: make(), leaf: make(), ball: make(), z: make() } as Record<ParticleKind, Particle[]>
  }, [])

  const geos = useMemo(
    () => ({
      heart: heartGeometry(),
      star: starGeometry(),
      leaf: leafGeometry(),
      ball: new THREE.IcosahedronGeometry(0.5, 0),
      z: zGeometry(),
    }),
    [],
  )
  const mats = useMemo(
    () => ({
      heart: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
      star: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
      leaf: new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 0.8, side: THREE.DoubleSide }),
      ball: new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 0.55 }),
      z: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
    }),
    [],
  )

  const pending = useRef<(EmitOptions & { at: number })[]>([])
  const cursor = useRef<Record<ParticleKind, number>>({ heart: 0, star: 0, leaf: 0, ball: 0, z: 0 })
  const tmp = useMemo(
    () => ({
      m: new THREE.Matrix4(),
      zero: new THREE.Matrix4().makeScale(0, 0, 0),
      q: new THREE.Quaternion(),
      q2: new THREE.Quaternion(),
      e: new THREE.Euler(),
      s: new THREE.Vector3(),
      c: new THREE.Color(),
      zAxis: new THREE.Vector3(0, 0, 1),
    }),
    [],
  )

  useLayoutEffect(() => {
    const white = new THREE.Color('#ffffff')
    for (const k of KINDS) {
      const mesh = meshes.current[k]
      if (!mesh) continue
      for (let i = 0; i < POOL; i++) {
        mesh.setMatrixAt(i, tmp.zero)
        mesh.setColorAt(i, white)
      }
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }, [tmp])

  const spawn = (o: EmitOptions) => {
    const pool = pools[o.kind]
    const mesh = meshes.current[o.kind]
    if (!mesh) return
    const n = o.count ?? 6
    const spread = o.spread ?? 0.3
    const colors = o.colors ?? ['#ffffff']
    for (let j = 0; j < n; j++) {
      const idx = cursor.current[o.kind]
      cursor.current[o.kind] = (idx + 1) % POOL
      const p = pool[idx]
      p.active = true
      p.age = 0
      p.life = (o.life ?? 1.6) * (0.8 + Math.random() * 0.4)
      p.pos
        .copy(o.position)
        .add(
          tmp.s.set((Math.random() - 0.5) * spread * 2, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread * 2),
        )
      const ang = Math.random() * Math.PI * 2
      const sp = (o.speed ?? 1) * (0.4 + Math.random() * 0.8)
      p.vel.set(Math.cos(ang) * sp, (o.upward ?? 1) * (0.7 + Math.random() * 0.6), Math.sin(ang) * sp)
      p.size = (o.size ?? 0.2) * (0.75 + Math.random() * 0.5)
      p.rot = Math.random() * Math.PI * 2
      p.spin = (Math.random() - 0.5) * 6
      p.gravity = o.gravity ?? 0
      p.drag = o.drag ?? 0.6
      p.floor = o.floor ?? -Infinity
      p.sway = o.sway ?? 0
      p.seed = Math.random() * 10
      tmp.c.set(colors[Math.floor(Math.random() * colors.length)])
      mesh.setColorAt(idx, tmp.c)
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const now = clock.elapsedTime
    while (incoming.length) {
      const o = incoming.shift()!
      pending.current.push({ ...o, at: now + (o.delay ?? 0) })
    }
    if (pending.current.length) {
      pending.current = pending.current.filter((o) => {
        if (now >= o.at) {
          spawn(o)
          return false
        }
        return true
      })
    }

    for (const k of KINDS) {
      const mesh = meshes.current[k]
      if (!mesh) continue
      const pool = pools[k]
      const billboard = k === 'heart' || k === 'star' || k === 'z'
      let dirty = false
      for (let i = 0; i < POOL; i++) {
        const p = pool[i]
        if (!p.active) continue
        dirty = true
        p.age += dt
        if (p.age >= p.life) {
          p.active = false
          mesh.setMatrixAt(i, tmp.zero)
          continue
        }
        p.vel.y -= p.gravity * dt
        p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt))
        p.pos.addScaledVector(p.vel, dt)
        if (p.sway) {
          p.pos.x += Math.sin(p.age * 5 + p.seed) * p.sway * dt
          p.pos.z += Math.cos(p.age * 4 + p.seed) * p.sway * dt
        }
        if (p.pos.y < p.floor) {
          p.pos.y = p.floor
          p.vel.y = Math.abs(p.vel.y) * 0.35
          p.vel.x *= 0.6
          p.vel.z *= 0.6
          p.spin *= 0.5
        }
        p.rot += p.spin * dt

        const fadeIn = Math.min(1, p.age / 0.18)
        const fadeOut = Math.min(1, (p.life - p.age) / 0.45)
        const pop = 1 + 0.3 * Math.sin(Math.min(1, p.age / 0.35) * Math.PI)
        tmp.s.setScalar(Math.max(0.0001, p.size * fadeIn * fadeOut * pop))

        if (billboard) {
          const roll = k === 'star' ? p.rot : Math.sin(p.age * 3 + p.seed) * 0.35
          tmp.q2.setFromAxisAngle(tmp.zAxis, roll)
          tmp.q.copy(camera.quaternion).multiply(tmp.q2)
        } else {
          tmp.e.set(p.rot, p.rot * 0.7, p.rot * 1.3)
          tmp.q.setFromEuler(tmp.e)
        }
        tmp.m.compose(p.pos, tmp.q, tmp.s)
        mesh.setMatrixAt(i, tmp.m)
      }
      if (dirty) mesh.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <>
      {KINDS.map((k) => (
        <instancedMesh
          key={k}
          ref={(m: THREE.InstancedMesh | null) => {
            meshes.current[k] = m
          }}
          args={[geos[k], mats[k], POOL]}
          frustumCulled={false}
        />
      ))}
    </>
  )
}

/* ------------------------------------------------------------------ */
/*  會閃爍的發光點（螢火蟲、星星共用的 shader）                          */
/* ------------------------------------------------------------------ */

export function createGlowPointsMaterial(color: string, blending: THREE.Blending = THREE.AdditiveBlending) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uColor: { value: new THREE.Color(color) },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aSize;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float speed = 1.2 + fract(aPhase * 7.13) * 2.4;
        float tw = 0.5 + 0.5 * sin(uTime * speed + aPhase * 6.2831);
        vAlpha = (0.25 + 0.75 * tw) * uOpacity;
        gl_PointSize = aSize * uPixelRatio * (220.0 / -mv.z) * (0.75 + 0.25 * tw);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = pow(smoothstep(0.5, 0.0, d), 1.8);
        float core = 1.0 - smoothstep(0.0, 0.12, d);
        gl_FragColor = vec4(uColor + core * 0.6, a * vAlpha);
        #include <colorspace_fragment>
      }
    `,
  })
}

/** 環繞小島飛舞的螢火蟲 / 小精靈 */
export function Fireflies({ count = 42 }: { count?: number }) {
  const { geometry, base } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const phase = new Float32Array(count)
    const size = new Float32Array(count)
    const base: number[] = []
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 1.2 + Math.random() * 7
      const y = 0.5 + Math.random() * 3.2
      base.push(Math.cos(a) * r, y, Math.sin(a) * r)
      phase[i] = Math.random()
      size[i] = 0.9 + Math.random() * 1.1
    }
    pos.set(base)
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    return { geometry: g, base }
  }, [count])
  const material = useMemo(() => createGlowPointsMaterial('#fff0a0'), [])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const pos = geometry.attributes.position as THREE.BufferAttribute
    const ph = geometry.attributes.aPhase as THREE.BufferAttribute
    for (let i = 0; i < count; i++) {
      const p = ph.getX(i) * 20
      pos.setXYZ(
        i,
        base[i * 3] + Math.sin(t * 0.45 + p) * 0.6,
        base[i * 3 + 1] + Math.sin(t * 0.8 + p * 2) * 0.35,
        base[i * 3 + 2] + Math.cos(t * 0.5 + p) * 0.6,
      )
    }
    pos.needsUpdate = true
    material.uniforms.uTime.value = t
    material.uniforms.uOpacity.value = sceneState.nums.firefly
  })

  return <points geometry={geometry} material={material} frustumCulled={false} />
}
