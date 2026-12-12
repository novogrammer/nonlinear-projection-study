import * as THREE from 'three/webgpu'
import { Fn, cos, sin, float, fract, instanceIndex, positionGeometry, pow, uniform, vec4 } from 'three/tsl'
import type { StudyScene, RenderContext } from './StudyScene'

export class TorusKnotScene implements StudyScene {
  readonly settings = {
    exponent: 3, rings: 16, lanes: 8, turns: 1, size: 0.3,
    ambient: 1, directional: 3, bloom: 0, duration: 8,
  }
  readonly controls = [
    this.control('exponent', '投影指数', 1, 6, 0.1),
    this.control('rings', '奥行きの配置数', 1, 160, 1),
    this.control('lanes', '角度方向の配置数', 1, 24, 1),
    this.control('turns', '配置の巻き数', -3, 3, 0.1),
    this.control('size', 'サイズ', 0.05, 1, 0.05),
    this.control('ambient', '環境光', 0, 4, 0.1),
    this.control('directional', '平行光', 0, 8, 0.1),
    this.control('bloom', 'Bloom', 0, 2, 0.05),
    this.control('duration', 'ループ秒数', 2, 16, 1),
  ]
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly geometry = new THREE.TorusKnotGeometry(1, 0.3, 96, 12)
  private readonly material = new THREE.MeshStandardNodeMaterial({
    color: 0x7fcaff, roughness: 0.45, metalness: 0,
  })
  private readonly ambient = new THREE.AmbientLight(0xffffff, this.settings.ambient)
  private readonly directional = new THREE.DirectionalLight(0xffffff, this.settings.directional)
  private readonly phase = uniform(0)
  private readonly exponent = uniform(this.settings.exponent)
  private readonly rings = uniform(this.settings.rings)
  private readonly lanes = uniform(this.settings.lanes)
  private readonly turns = uniform(this.settings.turns)
  private readonly size = uniform(this.settings.size)
  private readonly aspect = uniform(1)
  private readonly webglDepth = uniform(0)
  private readonly mesh: THREE.InstancedMesh

  get duration() { return this.settings.duration }
  get bloom() { return { strength: this.settings.bloom, radius: 0.35, threshold: 1 } }

  private control(key: keyof TorusKnotScene['settings'], label: string, min: number, max: number, step: number) {
    return { label, min, max, step,
      getValue: () => this.settings[key],
      setValue: (value: number) => { this.settings[key] = value },
    }
  }

  constructor() {
    this.scene.background = new THREE.Color(0x010308)
    this.geometry.rotateX(0.35)
    this.geometry.rotateY(0.45)
    this.directional.position.set(3, 4, 5)
    this.scene.add(this.ambient, this.directional, this.directional.target)

    this.material.vertexNode = Fn(() => {
      const id = float(instanceIndex)
      const ring = id.div(this.lanes).floor()
      const objectPhase = fract(ring.div(this.rings).add(this.phase))
      const angle = id.mod(this.lanes).div(this.lanes)
        .add(ring.div(this.rings).mul(this.turns)).mul(Math.PI * 2)
      const radialScale = pow(objectPhase, this.exponent)
      const radius = radialScale.mul(2.8)
      // Each ring has a fixed angle offset; animation changes only radius and depth.
      const local = positionGeometry.mul(this.size)
      const x = cos(angle).mul(radius).add(local.x.mul(radialScale)).div(this.aspect)
      const y = sin(angle).mul(radius).add(local.y.mul(radialScale))
      // Keep local Z so individual surfaces and different knots can occlude each other.
      const depth = float(1).sub(objectPhase).sub(local.z.mul(objectPhase).mul(0.1))
        .clamp(0.00001, 0.99999)
      const clipDepth = depth.mul(this.webglDepth.add(1)).sub(this.webglDepth)
      return vec4(x, y, clipDepth, 1)
    })()
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, 160 * 24)
    this.mesh.count = this.settings.rings * this.settings.lanes
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
  }

  update(time: number, context: RenderContext) {
    this.phase.value = ((time / this.duration) % 1 + 1) % 1
    this.exponent.value = this.settings.exponent
    this.rings.value = this.settings.rings
    this.lanes.value = this.settings.lanes
    this.turns.value = this.settings.turns
    this.size.value = this.settings.size
    this.aspect.value = context.width / context.height
    this.webglDepth.value = context.coordinateSystem === THREE.WebGLCoordinateSystem ? 1 : 0
    this.mesh.count = this.settings.rings * this.settings.lanes
    this.ambient.intensity = this.settings.ambient
    this.directional.intensity = this.settings.directional
  }

  dispose() {
    this.scene.clear()
    this.mesh.dispose()
    this.geometry.dispose()
    this.material.dispose()
    this.directional.dispose()
  }
}
