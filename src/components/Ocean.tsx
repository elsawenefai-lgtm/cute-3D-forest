import { useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { sceneState } from '../lib/state'
import { flatMat, seeded } from '../lib/terrain'
import { isTap } from '../lib/interaction'
import { showToast } from '../lib/store'
import { BEACH, BEACH_WATER_E, ISLAND_R, SEA_Y } from '../lib/islandLayout'
import { emitParticles } from './Particles'

/* ================================================================== */
/*  無邊際的大海洋                                                      */
/* ================================================================== */

const DAY = { shallow: '#8fe6e4', mid: '#3fbfe6', deep: '#1f7fd6' }
const NIGHT = { shallow: '#3f7fa8', mid: '#24507f', deep: '#142c5c' }

/**
 * 一整片大平面，用 shader 畫出：
 * - 靠近小島與沙灘的淺水綠 → 遠方的深藍漸層
 * - 一圈圈往岸邊推的白色海浪
 * - 波光粼粼的小亮點
 * - 遠方慢慢融進地平線
 */
export function Ocean() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uShallow: { value: new THREE.Color(DAY.shallow) },
          uMid: { value: new THREE.Color(DAY.mid) },
          uDeep: { value: new THREE.Color(DAY.deep) },
          uHorizon: { value: new THREE.Color() },
          uFoam: { value: new THREE.Color('#ffffff') },
          uBeachC: { value: new THREE.Vector2(Math.cos(BEACH.angle) * BEACH.u, Math.sin(BEACH.angle) * BEACH.u) },
          uBeachDir: { value: new THREE.Vector2(Math.cos(BEACH.angle), Math.sin(BEACH.angle)) },
          uBeachAxes: { value: new THREE.Vector2(BEACH.ar, BEACH.at) },
          uIslandR: { value: ISLAND_R },
          uWaterE: { value: BEACH_WATER_E },
        },
        vertexShader: /* glsl */ `
          varying vec3 vWorld;
          void main() {
            vec4 w = modelMatrix * vec4(position, 1.0);
            vWorld = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uShallow;
          uniform vec3 uMid;
          uniform vec3 uDeep;
          uniform vec3 uHorizon;
          uniform vec3 uFoam;
          uniform vec2 uBeachC;
          uniform vec2 uBeachDir;
          uniform vec2 uBeachAxes;
          uniform float uIslandR;
          uniform float uWaterE;
          varying vec3 vWorld;

          float islandR(float a) {
            return uIslandR * (1.0 + 0.1 * sin(2.0 * a + 0.6) + 0.07 * sin(3.0 * a + 2.1) + 0.04 * sin(5.0 * a + 0.3));
          }

          void main() {
            vec2 p = vWorld.xz;
            float r = length(p);
            float a = atan(p.y, p.x);
            // 離小島岩壁的距離（岩壁在海面附近大約往外 0.35）
            float dIsland = r - islandR(a) - 0.35;
            // 離沙灘海岸線的距離
            vec2 q = p - uBeachC;
            vec2 local = vec2(dot(q, uBeachDir), dot(q, vec2(-uBeachDir.y, uBeachDir.x)));
            float e = length(local / uBeachAxes);
            float dBeach = (e - uWaterE) * min(uBeachAxes.x, uBeachAxes.y);
            float shore = min(dIsland, dBeach);

            // 淺水綠 → 藍 → 深藍
            vec3 col = mix(uShallow, uMid, smoothstep(0.0, 9.0, shore));
            col = mix(col, uDeep, smoothstep(14.0, 90.0, r - uIslandR));

            // 柔和的波紋
            float w1 = sin(p.x * 0.42 + uTime * 0.9) * sin(p.y * 0.37 - uTime * 0.7);
            float w2 = sin((p.x + p.y) * 0.9 + uTime * 1.4) * 0.5 + sin((p.x - p.y) * 1.3 - uTime * 1.1) * 0.35;
            float wave = w1 + w2;
            col += wave * 0.022;

            // 波光：細細的白色亮點
            float glint = sin(p.x * 2.3 + sin(p.y * 1.7 + uTime) * 2.0 + uTime * 1.6) * sin(p.y * 2.1 - uTime * 1.3);
            col = mix(col, vec3(1.0), smoothstep(0.93, 0.99, glint) * 0.45 * (1.0 - smoothstep(20.0, 60.0, r)));

            // 往岸邊推的海浪（一圈一圈的白線）
            float near = 1.0 - smoothstep(0.0, 4.0, shore);
            float band = sin(shore * 3.0 + uTime * 1.8 + sin(a * 7.0) * 0.6);
            float foam = smoothstep(0.82, 0.98, band) * near * 0.85;
            // 岸邊一直都有的白色浪花
            foam = max(foam, 1.0 - smoothstep(0.0, 0.45 + 0.15 * sin(a * 11.0 + uTime * 2.0), shore));
            col = mix(col, uFoam, clamp(foam, 0.0, 1.0));

            // 遠方融進地平線
            float dist = length(vWorld - cameraPosition);
            col = mix(col, uHorizon, smoothstep(90.0, 480.0, dist));

            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }
        `,
      }),
    [],
  )
  const tmp = useMemo(() => ({ day: Object.values(DAY).map((c) => new THREE.Color(c)), night: Object.values(NIGHT).map((c) => new THREE.Color(c)) }), [])
  useFrame(({ clock }) => {
    const u = material.uniforms
    u.uTime.value = clock.elapsedTime
    const n = THREE.MathUtils.clamp((sceneState.t - 0.6) / 1.4, 0, 1)
    u.uShallow.value.lerpColors(tmp.day[0], tmp.night[0], n)
    u.uMid.value.lerpColors(tmp.day[1], tmp.night[1], n)
    u.uDeep.value.lerpColors(tmp.day[2], tmp.night[2], n)
    u.uFoam.value.setScalar(1 - n * 0.35)
    u.uHorizon.value.copy(sceneState.colors.skyBottom).lerp(sceneState.colors.skyTop, 0.25)
  })
  return (
    <mesh material={material} position={[0, SEA_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-5} onClick={(e) => e.stopPropagation()}>
      <circleGeometry args={[700, 96]} />
    </mesh>
  )
}

/* ================================================================== */
/*  小島周圍的小小島                                                    */
/* ================================================================== */

const islet = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2)
const ball = new THREE.SphereGeometry(1, 18, 12)
const leafGeo = new THREE.SphereGeometry(1, 12, 8)

/** 椰子樹：彎彎的樹幹 + 一圈下垂的葉子 */
function Palm({ h = 1.4, lean = 0.25 }: { h?: number; lean?: number }) {
  const seg = 5
  return (
    <group rotation={[0, 0, lean]}>
      {Array.from({ length: seg }, (_, i) => (
        <mesh key={i} geometry={ball} material={flatMat(i % 2 ? '#c9935f' : '#b98352', 0.9)} position={[Math.sin((i / seg) * 1.2) * 0.15, (i + 0.5) * (h / seg), 0]} scale={[0.09 - i * 0.008, h / seg / 1.7, 0.09 - i * 0.008]} />
      ))}
      <group position={[Math.sin(1.2) * 0.15, h, 0]}>
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2
          return (
            <mesh key={i} geometry={leafGeo} material={flatMat(i % 2 ? '#7fcf86' : '#94dc8f', 0.8)} position={[Math.cos(a) * 0.38, -0.08, Math.sin(a) * 0.38]} rotation={[0, -a, -0.45]} scale={[0.48, 0.05, 0.14]} />
          )
        })}
        {[0, 2.1, 4.2].map((a) => (
          <mesh key={a} geometry={ball} material={flatMat('#9a6a3f', 0.7)} position={[Math.cos(a) * 0.08, -0.1, Math.sin(a) * 0.08]} scale={0.07} />
        ))}
      </group>
    </group>
  )
}

function PuffTree({ color }: { color: string }) {
  return (
    <group>
      <mesh material={flatMat('#d9a48a')} position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.07, 0.1, 0.6, 8]} />
      </mesh>
      {[
        [0, 0.85, 0, 0.42],
        [0.25, 0.72, 0.1, 0.3],
        [-0.22, 0.74, -0.05, 0.3],
        [0.05, 1.12, 0, 0.28],
      ].map(([x, y, z, s], i) => (
        <mesh key={i} geometry={ball} material={flatMat(color, 0.9)} position={[x, y, z]} scale={s} />
      ))}
    </group>
  )
}

const ISLETS: { a: number; d: number; s: number; kind: 'palm' | 'tree' | 'rock' | 'twin' }[] = [
  { a: 1.25, d: 31, s: 1.6, kind: 'palm' },
  { a: 1.9, d: 26, s: 1.1, kind: 'tree' },
  { a: 2.6, d: 38, s: 2.0, kind: 'twin' },
  { a: 3.3, d: 28, s: 1.3, kind: 'rock' },
  { a: 3.9, d: 44, s: 2.3, kind: 'palm' },
  { a: 4.6, d: 30, s: 1.4, kind: 'tree' },
  { a: 5.3, d: 36, s: 1.8, kind: 'twin' },
  { a: 5.95, d: 27, s: 1.0, kind: 'rock' },
  { a: 0.05, d: 48, s: 2.4, kind: 'tree' },
  { a: 0.85, d: 55, s: 2.2, kind: 'palm' },
]
const TREE_COLORS = ['#ffbcd3', '#b5ecd6', '#d6c4ff', '#ffcfb3']

function Islet({ s, kind, seed }: { s: number; kind: (typeof ISLETS)[number]['kind']; seed: number }) {
  const foam = useRef<THREE.Mesh>(null!)
  useFrame(({ clock }) => {
    const k = 1 + Math.sin(clock.elapsedTime * 1.3 + seed) * 0.04
    foam.current.scale.set(1.75 * k, 1.75 * k, 1)
  })
  const rnd = seeded(seed)
  const rot = rnd() * Math.PI * 2
  return (
    <group scale={s} rotation={[0, rot, 0]}>
      {/* 浪花圈 */}
      <mesh ref={foam} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.82, 1, 40]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.7} depthWrite={false} />
      </mesh>
      {/* 沙子 + 草地 */}
      <mesh geometry={islet} material={flatMat('#f6e2b0', 0.95)} scale={[1.45, 0.32, 1.35]} position={[0, -0.12, 0]} />
      {kind !== 'rock' && <mesh geometry={islet} material={flatMat('#a9db8e', 0.9)} scale={[0.95, 0.3, 0.88]} position={[0.08, 0.02, -0.05]} />}
      {kind === 'rock' && (
        <>
          <mesh geometry={ball} material={flatMat('#d6cbd8', 0.9)} position={[0.1, 0.18, 0]} scale={[0.6, 0.45, 0.5]} />
          <mesh geometry={ball} material={flatMat('#e3d9e3', 0.9)} position={[-0.45, 0.1, 0.25]} scale={[0.32, 0.26, 0.3]} />
        </>
      )}
      {kind === 'palm' && (
        <group position={[0.1, 0.2, 0]} scale={0.8}>
          <Palm />
        </group>
      )}
      {kind === 'tree' && (
        <group position={[0, 0.2, 0]} scale={0.8}>
          <PuffTree color={TREE_COLORS[seed % TREE_COLORS.length]} />
        </group>
      )}
      {kind === 'twin' && (
        <>
          <group position={[-0.25, 0.2, 0.1]} scale={0.75}>
            <Palm lean={-0.3} />
          </group>
          <group position={[0.35, 0.18, -0.15]} scale={0.6}>
            <PuffTree color={TREE_COLORS[(seed + 1) % TREE_COLORS.length]} />
          </group>
        </>
      )}
    </group>
  )
}

export function SmallIslands() {
  return (
    <>
      {ISLETS.map((it, i) => (
        <group key={i} position={[Math.cos(it.a) * it.d, SEA_Y, Math.sin(it.a) * it.d]}>
          <Islet s={it.s} kind={it.kind} seed={i * 7 + 3} />
        </group>
      ))}
    </>
  )
}

/* ================================================================== */
/*  天空中飛翔的海鷗                                                    */
/* ================================================================== */

const GULLS = [
  { r: 13, y: 8.5, speed: 0.22, phase: 0, cx: 1, cz: 1 },
  { r: 17, y: 10.5, speed: -0.16, phase: 2.4, cx: -2, cz: 0 },
]

function Gull({ r, y, speed, phase, cx, cz }: (typeof GULLS)[number]) {
  const root = useRef<THREE.Group>(null!)
  const wingL = useRef<THREE.Group>(null!)
  const wingR = useRef<THREE.Group>(null!)
  const flapBoost = useRef(0)
  const white = flatMat('#ffffff', 0.7)
  const grey = flatMat('#c9d3e0', 0.7)
  const tip = flatMat('#5b6577', 0.6)
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const a = phase + t * speed
    root.current.position.set(cx + Math.cos(a) * r, y + Math.sin(t * 0.7 + phase) * 0.6, cz + Math.sin(a) * r)
    // 面向飛行方向
    root.current.rotation.y = -a + (speed < 0 ? Math.PI : 0)
    root.current.rotation.z = Math.sin(t * 0.5 + phase) * 0.15 * Math.sign(speed)
    flapBoost.current = Math.max(0, flapBoost.current - dt)
    // 拍幾下翅膀，再滑翔一會兒
    const cycle = (t + phase) % 4.5
    const flapping = cycle < 1.6 || flapBoost.current > 0
    const flap = flapping ? Math.sin(t * (flapBoost.current > 0 ? 16 : 9)) * 0.55 : 0.08 + Math.sin(t * 1.5) * 0.04
    wingL.current.rotation.z = flap
    wingR.current.rotation.z = -flap
  })
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    flapBoost.current = 1.5
    const p = new THREE.Vector3()
    root.current.getWorldPosition(p)
    emitParticles({ kind: 'heart', position: p, count: 5, colors: ['#ffffff', '#bfe6ff', '#ff9ec0'], speed: 0.6, upward: 0.8, life: 1.4, size: 0.22, spread: 0.3 })
    showToast('🕊️ 海鷗：啾啾～')
  }
  return (
    <group ref={root} onClick={onClick} scale={1.3}>
      {/* 身體、頭、嘴、尾巴 */}
      <mesh geometry={ball} material={white} scale={[0.14, 0.12, 0.32]} />
      <mesh geometry={ball} material={white} position={[0, 0.07, 0.27]} scale={0.1} />
      <mesh material={flatMat('#ffb347', 0.5)} position={[0, 0.05, 0.39]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.03, 0.1, 8]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={ball} material={flatMat('#2a2a35', 0.3)} position={[s * 0.06, 0.1, 0.33]} scale={0.016} />
      ))}
      <mesh geometry={ball} material={grey} position={[0, 0.01, -0.33]} scale={[0.1, 0.03, 0.12]} />
      {/* 翅膀 */}
      <group ref={wingL} position={[0.1, 0.04, 0]}>
        <mesh geometry={ball} material={grey} position={[0.3, 0, 0]} scale={[0.32, 0.025, 0.13]} />
        <mesh geometry={ball} material={tip} position={[0.58, 0, -0.02]} scale={[0.1, 0.022, 0.08]} />
      </group>
      <group ref={wingR} position={[-0.1, 0.04, 0]}>
        <mesh geometry={ball} material={grey} position={[-0.3, 0, 0]} scale={[0.32, 0.025, 0.13]} />
        <mesh geometry={ball} material={tip} position={[-0.58, 0, -0.02]} scale={[0.1, 0.022, 0.08]} />
      </group>
    </group>
  )
}

export function Seagulls() {
  return (
    <>
      {GULLS.map((g, i) => (
        <Gull key={i} {...g} />
      ))}
    </>
  )
}
