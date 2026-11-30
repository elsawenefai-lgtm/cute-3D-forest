import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { appStore, goToScene, showToast, useApp } from '../lib/store'
import { sceneState } from '../lib/state'
import { flatMat, softMat } from '../lib/terrain'
import { doors, later, planPath, player, setActivity, showMarker, sitAt, teleport, walkTo, type Circle } from '../lib/player'
import { isTap, useHover } from '../lib/interaction'
import { Character, WalkMarker } from './Character'
import { Clickable } from './Clickable'
import { Shadowed } from './Island'
import { emitParticles } from './Particles'
import {
  Bed, Bookshelf, Chair, Cushion, Desk, FairyLights, FloorLamp, LAYOUT, Plant, ROOM, Rug, SnackModel, TeaTable, Wardrobe, type SnackKind,
} from './Furniture'

const { halfW, halfD, H } = ROOM
const flat = () => 0
const v = (x: number, z: number, y = 0) => new THREE.Vector3(x, y, z)

/* ---------------- 走路範圍與障礙物 ---------------- */
const OBSTACLES: Circle[] = [
  { x: -2.75, z: -2.3, r: 0.95 },
  { x: -2.75, z: -1.1, r: 0.95 },
  { x: -0.9, z: -2.6, r: 0.6 },
  { x: -0.1, z: -2.6, r: 0.6 },
  { x: 1.0, z: -2.7, r: 0.5 },
  { x: 1.7, z: -2.7, r: 0.5 },
  { x: 2.75, z: -2.5, r: 0.55 },
  { x: 3.4, z: -2.5, r: 0.55 },
  { x: 3.05, z: -1.62, r: 0.4 },
  { x: LAYOUT.table.x, z: LAYOUT.table.z, r: 0.85 },
  { x: LAYOUT.lamp.x, z: LAYOUT.lamp.z, r: 0.35 },
  { x: LAYOUT.plant.x, z: LAYOUT.plant.z, r: 0.4 },
]
const clampRoom = ([x, z]: [number, number]): [number, number] => [
  THREE.MathUtils.clamp(x, -halfW + 0.4, halfW - 0.4),
  THREE.MathUtils.clamp(z, -halfD + 0.4, halfD - 0.35),
]
const go = (to: THREE.Vector3, then?: () => void, facing: number | null = null) =>
  walkTo(planPath(player.pos, to, OBSTACLES, clampRoom), then, facing)

/* 每個家具前的站位 */
const SPOTS = {
  bed: v(-1.62, -1.25),
  wardrobe: v(LAYOUT.wardrobe.x, -1.5),
  bookshelf: v(LAYOUT.bookshelf.x, -1.75),
  chair: v(LAYOUT.chair.x, -0.9),
  cushion: v(LAYOUT.cushion.x, 2.4),
  door: v(3.1, LAYOUT.door.z),
  doorway: v(3.9, LAYOUT.door.z),
  entry: v(2.7, LAYOUT.door.z),
}

/* ---------------- 互動 ---------------- */
function enterBed() {
  if (player.activity === 'sleep') {
    wakeUp()
    return
  }
  go(SPOTS.bed, () => {
    // 腳底原點放在床中段、身體往床頭方向躺
    sitAt(v(LAYOUT.bed.x, -1.25, 0.8), 0, 'lie', 'sleep')
    showToast('晚安～ 呼呼大睡中 💤')
  }, -Math.PI / 2)
}

export function wakeUp() {
  player.pose = 'stand'
  player.token++
  setActivity('idle')
  player.pos.copy(SPOTS.bed)
  player.targetFacing = Math.PI / 2
  player.cheer = 0.2
  showToast('早安！睡得好飽 ☀️')
}

function useDesk() {
  go(SPOTS.chair, () => {
    sitAt(v(LAYOUT.chair.x, LAYOUT.chair.z - 0.05, 0.55 - 0.47), Math.PI, 'sit', 'type')
  })
}

function readBook() {
  go(SPOTS.bookshelf, () => {
    later(() => {
      player.targetFacing = 0
      setActivity('read')
    }, 250)
  }, Math.PI)
}

function openWardrobe() {
  go(SPOTS.wardrobe, () => {
    appStore.set({ panel: 'wardrobe' })
    later(() => {
      player.targetFacing = 0
      setActivity('dress')
    }, 350)
  }, Math.PI)
}

export function exitRoom() {
  if (appStore.get().fading) return
  go(SPOTS.door, () => {
    doors.indoor.target = 1
    later(() => {
      walkTo([SPOTS.doorway])
      later(() => goToScene('outdoor'), 280)
    }, 420)
  }, Math.PI / 2)
}

/* ---------------- 點心 ---------------- */
interface SnackState {
  kind: SnackKind
  pos: [number, number, number]
  eaten: boolean
  eating: number // -1 = 沒在吃
  respawn: number
}

function Snacks({ snacks }: { snacks: { current: SnackState[] } }) {
  const refs = useRef<THREE.Group[]>([])
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    snacks.current.forEach((s, i) => {
      const g = refs.current[i]
      if (!g) return
      if (s.eaten && t > s.respawn) {
        s.eaten = false
        s.eating = -1
        g.scale.setScalar(0.001)
        const p = new THREE.Vector3()
        g.getWorldPosition(p)
        emitParticles({ kind: 'star', position: p.add(v(0, 0, 0.2)), count: 5, colors: ['#ffe066', '#ffb3cb'], speed: 0.5, upward: 1, life: 1, size: 0.08, spread: 0.1 })
      }
      // 中途離開就把點心恢復原狀
      if (s.eating >= 0 && player.activity !== 'eat') s.eating = -1
      let target = s.eaten ? 0.001 : 1
      if (s.eating >= 0) {
        const bites = Math.floor((t - s.eating) / 0.8)
        target = Math.max(0.2, 1 - bites * 0.27)
      }
      g.scale.setScalar(THREE.MathUtils.damp(g.scale.x, target, 10, dt))
      g.visible = g.scale.x > 0.01
    })
  })
  return (
    <>
      {snacks.current.map((s, i) => (
        <group
          key={i}
          position={s.pos}
          ref={(g) => {
            if (g) refs.current[i] = g
          }}
        >
          <SnackModel kind={s.kind} />
        </group>
      ))}
    </>
  )
}

/* ---------------- 窗外天空 ---------------- */
export function useSkyMaterial() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTop: { value: new THREE.Color() }, uBottom: { value: new THREE.Color() } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uTop;
          uniform vec3 uBottom;
          varying vec2 vUv;
          void main() {
            gl_FragColor = vec4(mix(uBottom, uTop, smoothstep(0.0, 1.0, vUv.y)), 1.0);
            #include <colorspace_fragment>
          }
        `,
      }),
    [],
  )
  useFrame(() => {
    mat.uniforms.uTop.value.copy(sceneState.colors.skyTop)
    mat.uniforms.uBottom.value.copy(sceneState.colors.skyBottom)
  })
  return mat
}

export function Window({ w, h, sky, curtain = '#ffb3c8' }: { w: number; h: number; sky: THREE.Material; curtain?: string }) {
  const frame = flatMat('#fff6f0')
  return (
    <group>
      <mesh material={sky}>
        <planeGeometry args={[w, h]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={`v${s}`} position={[(s * w) / 2, 0, 0.03]} material={frame}>
          <boxGeometry args={[0.1, h + 0.1, 0.08]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`h${s}`} position={[0, (s * h) / 2, 0.03]} material={frame}>
          <boxGeometry args={[w + 0.1, 0.1, 0.08]} />
        </mesh>
      ))}
      <mesh position={[0, 0, 0.03]} material={frame}>
        <boxGeometry args={[0.05, h, 0.05]} />
      </mesh>
      <mesh position={[0, 0, 0.03]} material={frame}>
        <boxGeometry args={[w, 0.05, 0.05]} />
      </mesh>
      {/* 窗簾 */}
      {[-1, 1].map((s) => (
        <mesh key={`c${s}`} position={[s * (w / 2 + 0.12), -0.05, 0.1]} material={softMat(curtain, 1)}>
          <boxGeometry args={[0.26, h + 0.4, 0.05]} />
        </mesh>
      ))}
      <mesh position={[0, -h / 2 - 0.08, 0.1]} material={frame}>
        <boxGeometry args={[w + 0.3, 0.06, 0.22]} />
      </mesh>
    </group>
  )
}

/* ---------------- 牆面（鏡頭在牆外時自動隱藏） ---------------- */
export function Wall({ position, rotationY, normal, children }: { position: [number, number, number]; rotationY: number; normal: [number, number, number]; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null!)
  const n = useMemo(() => new THREE.Vector3(...normal), [normal])
  const p = useMemo(() => new THREE.Vector3(...position), [position])
  const tmp = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }) => {
    ref.current.visible = tmp.copy(camera.position).sub(p).dot(n) > 0.2
  })
  return (
    <group ref={ref} position={position} rotation={[0, rotationY, 0]}>
      {children}
    </group>
  )
}

/** 一面牆：寬 w、以本地 +z 為室內方向，可挖一個門洞 */
export function WallPanel({ w, door, wallColor = '#ffe1e8', wainsColor = '#ffc9d6' }: { w: number; door?: { at: number; width: number; height: number }; wallColor?: string; wainsColor?: string }) {
  const wall = softMat(wallColor, 0.95)
  const wains = softMat(wainsColor, 0.95)
  const trim = softMat('#fff6f0', 0.8)
  const pieces: { x: number; y: number; w: number; h: number }[] = []
  if (door) {
    const l = door.at - door.width / 2
    const r = door.at + door.width / 2
    pieces.push({ x: (-w / 2 + l) / 2, y: H / 2, w: l + w / 2, h: H })
    pieces.push({ x: (r + w / 2) / 2, y: H / 2, w: w / 2 - r, h: H })
    pieces.push({ x: door.at, y: (door.height + H) / 2, w: door.width, h: H - door.height })
  } else pieces.push({ x: 0, y: H / 2, w, h: H })
  return (
    <group>
      {pieces.map((pc, i) => (
        <group key={i}>
          <mesh position={[pc.x, pc.y, -0.1]} material={wall} receiveShadow>
            <boxGeometry args={[pc.w, pc.h, 0.2]} />
          </mesh>
          {pc.y - pc.h / 2 < 0.01 && (
            <>
              <mesh position={[pc.x, 0.45, 0.005]} material={wains} receiveShadow>
                <boxGeometry args={[pc.w, 0.9, 0.02]} />
              </mesh>
              <mesh position={[pc.x, 0.92, 0.02]} material={trim}>
                <boxGeometry args={[pc.w, 0.06, 0.05]} />
              </mesh>
              <mesh position={[pc.x, 0.05, 0.02]} material={trim}>
                <boxGeometry args={[pc.w, 0.1, 0.04]} />
              </mesh>
            </>
          )}
        </group>
      ))}
    </group>
  )
}

/* ---------------- 房門（可自由進出） ---------------- */
export function RoomDoor({ sky, onExit = exitRoom, color = '#e7ad74' }: { sky: THREE.Material; onExit?: () => void; color?: string }) {
  const { hovered, handlers } = useHover()
  const panel = useRef<THREE.Group>(null!)
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: 0.8, emissive: new THREE.Color(color), emissiveIntensity: 0 }), [color])
  useFrame((_, dt) => {
    doors.indoor.value = THREE.MathUtils.damp(doors.indoor.value, doors.indoor.target, 6, dt)
    panel.current.rotation.y = -doors.indoor.value * 1.45
    mat.emissiveIntensity = THREE.MathUtils.damp(mat.emissiveIntensity, hovered ? 0.2 : 0, 10, dt)
  })
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    onExit()
  }
  // 本地座標：門洞中心在 x = 0，室內朝 +z
  return (
    <group>
      {/* 門外的天空，開門時看得到 */}
      <mesh position={[0, 1.0, -0.35]} rotation={[0, Math.PI, 0]} material={sky}>
        <planeGeometry args={[1.2, 2.2]} />
      </mesh>
      <mesh position={[0, 1.0, -0.36]} material={sky}>
        <planeGeometry args={[1.2, 2.2]} />
      </mesh>
      {/* 門框 */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.5, 1.0, 0.02]} material={flatMat('#fff6f0')}>
          <boxGeometry args={[0.1, 2.0, 0.26]} />
        </mesh>
      ))}
      <mesh position={[0, 2.03, 0.02]} material={flatMat('#fff6f0')}>
        <boxGeometry args={[1.1, 0.1, 0.26]} />
      </mesh>
      {/* 門板：鉸鏈在 x = -0.45，向室內打開 */}
      <group ref={panel} position={[-0.45, 0, -0.02]} onClick={onClick} {...handlers}>
        <mesh position={[0.45, 1.0, 0]} material={mat} castShadow>
          <boxGeometry args={[0.9, 2.0, 0.07]} />
        </mesh>
        {[0.55, 1.35].map((y) => (
          <mesh key={y} position={[0.45, y, 0.04]} material={softMat('#d9975e')}>
            <boxGeometry args={[0.62, 0.55, 0.02]} />
          </mesh>
        ))}
        <mesh position={[0.78, 1.0, 0.07]} material={softMat('#ffd27a', 0.3)}>
          <sphereGeometry args={[0.05, 10, 8]} />
        </mesh>
        {/* 門上的花圈 */}
        <mesh position={[0.45, 1.62, 0.07]} material={flatMat('#7fcf6f')}>
          <torusGeometry args={[0.14, 0.04, 6, 14]} />
        </mesh>
        <mesh position={[0.45, 1.5, 0.1]} material={softMat('#ff7aa2')}>
          <sphereGeometry args={[0.04, 8, 6]} />
        </mesh>
      </group>
      {/* 門墊 */}
      <mesh position={[0, 0.01, 0.6]} material={softMat('#ffb3c8', 1)}>
        <boxGeometry args={[0.9, 0.02, 0.55]} />
      </mesh>
    </group>
  )
}

/* ---------------- 燈光 ---------------- */
function RoomLights({ sleeping }: { sleeping: boolean }) {
  const sun = useRef<THREE.DirectionalLight>(null!)
  const hemi = useRef<THREE.HemisphereLight>(null!)
  const amb = useRef<THREE.AmbientLight>(null!)
  const lamp = useRef<THREE.PointLight>(null!)
  const night = useRef<THREE.PointLight>(null!)
  const dim = useRef(1)
  const scene = useThree((s) => s.scene)
  const bg = useMemo(() => new THREE.Color(), [])
  const wallTone = useMemo(() => new THREE.Color('#f3d3dc'), [])
  useLayoutEffect(() => {
    scene.background = bg
    return () => {
      scene.background = null
    }
  }, [scene, bg])
  useFrame((_, dt) => {
    dim.current = THREE.MathUtils.damp(dim.current, sleeping ? 0.3 : 1, 2.5, dt)
    const d = dim.current
    const { nums, colors } = sceneState
    sun.current.color.copy(colors.sun)
    sun.current.intensity = nums.sunIntensity * 0.7 * d
    hemi.current.intensity = (0.55 + nums.hemiIntensity * 0.35) * d
    amb.current.intensity = (0.35 + nums.ambient * 0.4) * d
    lamp.current.intensity = (3 + nums.glow * 7) * d
    night.current.intensity = (1 - d) * 5
    bg.copy(colors.skyBottom).lerp(wallTone, 0.35).multiplyScalar(0.6 + 0.4 * d)
  })
  return (
    <>
      <ambientLight ref={amb} color="#fff1ea" />
      <hemisphereLight ref={hemi} color="#fff0f5" groundColor="#d9b38c" />
      <directionalLight
        ref={sun}
        position={[-7, 8, 3]}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />
      <pointLight ref={lamp} position={[0, 2.6, 0.3]} color="#ffd9a8" distance={14} decay={1.4} />
      <pointLight ref={night} position={[LAYOUT.bed.x + 0.6, 1.4, -1.2]} color="#9fa8ff" distance={6} decay={1.5} />
    </>
  )
}

/* ---------------- 整個室內場景 ---------------- */
export function Room() {
  const panel = useApp((s) => s.panel)
  const activity = useApp((s) => s.activity)
  const entry = useApp((s) => s.entry)
  const sky = useSkyMaterial()

  const snacks = useRef<SnackState[]>([
    { kind: 'cupcake', pos: [-0.28, 0.445, 0.22], eaten: false, eating: -1, respawn: 0 },
    { kind: 'cookies', pos: [0.25, 0.445, 0.2], eaten: false, eating: -1, respawn: 0 },
    { kind: 'cake', pos: [0.02, 0.445, -0.05], eaten: false, eating: -1, respawn: 0 },
  ])
  const clock = useThree((s) => s.clock)

  // 小人物進門
  useLayoutEffect(() => {
    if (entry === 'fromOutdoor') {
      teleport(SPOTS.doorway, -Math.PI / 2)
      doors.indoor.value = doors.indoor.target = 1
      walkTo([SPOTS.entry], () => {
        later(() => (doors.indoor.target = 0), 200)
      })
    } else {
      teleport(SPOTS.entry, -Math.PI / 2)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 關掉衣櫃面板時，回到一般站姿
  useEffect(() => {
    if (panel === 'none' && player.activity === 'dress') setActivity('idle')
  }, [panel])

  const eatSnack = () => {
    go(SPOTS.cushion, () => {
      sitAt(v(LAYOUT.cushion.x, LAYOUT.cushion.z, 0.16 - 0.47), Math.PI, 'sit', 'idle')
      const s = snacks.current.find((x) => !x.eaten && x.eating < 0)
      if (!s) {
        showToast('點心吃光光了，等一下會再出爐喔！')
        return
      }
      setActivity('eat')
      s.eating = clock.elapsedTime
      const crumbs = (n: number) =>
        later(() => {
          emitParticles({ kind: 'ball', position: v(LAYOUT.table.x + s.pos[0], LAYOUT.table.z + s.pos[2], 0.75), count: 4, colors: ['#e7b07a', '#fff1d6', '#ffb3c8'], speed: 0.6, upward: 1, gravity: 6, life: 0.9, size: 0.05, spread: 0.1, floor: 0.45 })
          if (n === 3) {
            s.eaten = true
            s.eating = -1
            s.respawn = clock.elapsedTime + 12
            setActivity('idle')
            emitParticles({ kind: 'heart', position: v(player.anchor.x, player.anchor.z, 1.6), count: 5, colors: ['#ff5c8d', '#ff8fb1', '#ffb3cb'], speed: 0.5, upward: 1.4, life: 1.6, size: 0.2, spread: 0.2 })
            showToast('好好吃！😋')
          }
        }, n * 800)
      // later 只會在沒有新指令時觸發，中途離開就不會吃完
      ;[1, 2, 3].forEach((n) => crumbs(n))
    })
  }

  const onFloor = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!isTap(e)) return
    const p = e.point.clone()
    if (player.activity === 'sleep') {
      wakeUp()
      return
    }
    showMarker(v(p.x, p.z))
    go(v(p.x, p.z))
  }

  const sleeping = activity === 'sleep'

  return (
    <group>
      <RoomLights sleeping={sleeping} />

      {/* 地板 */}
      <mesh position={[0, -0.1, 0]} receiveShadow onClick={onFloor} onPointerOver={(e) => e.stopPropagation()} material={softMat('#efc39a', 0.9)}>
        <boxGeometry args={[halfW * 2, 0.2, halfD * 2]} />
      </mesh>
      {Array.from({ length: 11 }, (_, i) => (
        <mesh key={i} position={[0, 0.002, -halfD + 0.5 + i * 0.5]} material={softMat('#e2b285', 0.9)} receiveShadow>
          <boxGeometry args={[halfW * 2, 0.002, 0.02]} />
        </mesh>
      ))}

      {/* 四面牆 */}
      <Wall position={[0, 0, -halfD]} rotationY={0} normal={[0, 0, 1]}>
        <WallPanel w={halfW * 2} />
        <group position={[LAYOUT.bed.x, 2.05, 0.02]}>
          <Window w={1.1} h={0.75} sky={sky} />
        </group>
        <FairyLights from={[-3.8, 2.75, 0.1]} to={[3.8, 2.75, 0.1]} count={22} sag={0.3} />
        {/* 牆上的愛心相框 */}
        <group position={[1.35, 2.55, 0.03]}>
          <mesh material={flatMat('#fff6f0')}>
            <boxGeometry args={[0.5, 0.4, 0.04]} />
          </mesh>
          <mesh position={[0, 0, 0.025]} material={softMat('#ffd6e0')}>
            <boxGeometry args={[0.4, 0.3, 0.01]} />
          </mesh>
        </group>
      </Wall>
      <Wall position={[-halfW, 0, 0]} rotationY={Math.PI / 2} normal={[1, 0, 0]}>
        <WallPanel w={halfD * 2} />
        <group position={[-0.3, 1.75, 0.02]}>
          <Window w={1.4} h={1.0} sky={sky} />
        </group>
        <FairyLights from={[-2.9, 2.75, 0.1]} to={[2.9, 2.75, 0.1]} count={16} sag={0.25} />
      </Wall>
      <Wall position={[halfW, 0, 0]} rotationY={-Math.PI / 2} normal={[-1, 0, 0]}>
        <WallPanel w={halfD * 2} door={{ at: LAYOUT.door.z, width: 1.0, height: 2.08 }} />
        <group position={[LAYOUT.door.z, 0, 0]}>
          <RoomDoor sky={sky} />
        </group>
      </Wall>
      <Wall position={[0, 0, halfD]} rotationY={Math.PI} normal={[0, 0, -1]}>
        <WallPanel w={halfW * 2} />
        <group position={[0, 1.75, 0.02]}>
          <Window w={1.4} h={1.0} sky={sky} />
        </group>
      </Wall>

      {/* 家具 */}
      <Shadowed>
      <Clickable position={[LAYOUT.bed.x, 0, LAYOUT.bed.z]} onSelect={enterBed} amp={0.06}>
        <Bed sleeping={sleeping} />
      </Clickable>
      <Clickable position={[LAYOUT.wardrobe.x, 0, LAYOUT.wardrobe.z]} onSelect={openWardrobe} amp={0.05}>
        <Wardrobe open={panel === 'wardrobe'} />
      </Clickable>
      <Clickable position={[LAYOUT.bookshelf.x, 0, LAYOUT.bookshelf.z]} onSelect={readBook} amp={0.05}>
        <Bookshelf />
      </Clickable>
      <Clickable position={[LAYOUT.desk.x, 0, LAYOUT.desk.z]} onSelect={useDesk} amp={0.06}>
        <Desk typing={activity === 'type'} />
      </Clickable>
      <Clickable position={[LAYOUT.chair.x, 0, LAYOUT.chair.z]} onSelect={useDesk} amp={0.1}>
        <Chair />
      </Clickable>
      <group position={[LAYOUT.table.x, 0, LAYOUT.table.z]}>
        <Rug />
      </group>
      <Clickable position={[LAYOUT.table.x, 0, LAYOUT.table.z]} onSelect={eatSnack} amp={0.1}>
        <TeaTable />
        <Snacks snacks={snacks} />
      </Clickable>
      <Clickable position={[LAYOUT.cushion.x, 0, LAYOUT.cushion.z]} onSelect={eatSnack} amp={0.25}>
        <Cushion color="#ffb3c8" />
      </Clickable>
      <group position={[LAYOUT.table.x, 0, LAYOUT.table.z - 0.95]}>
        <Cushion color="#c9b6ff" />
      </group>
      <group position={[LAYOUT.lamp.x, 0, LAYOUT.lamp.z]}>
        <FloorLamp />
      </group>
      <group position={[LAYOUT.plant.x, 0, LAYOUT.plant.z]}>
        <Plant />
      </group>
      </Shadowed>

      <Character scale={1} speed={2.4} heightAt={flat} />
      <WalkMarker heightAt={flat} />
    </group>
  )
}
