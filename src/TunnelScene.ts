import * as THREE from 'three/webgpu'
import { Fn, cos, sin, float, fract, instanceIndex, positionLocal, pow, uniform, vec3, vec4 } from 'three/tsl'
import type { StudyScene, RenderContext } from './StudyScene'

export interface TunnelSettings {
  exponent: number
  rings: number
  lanes: number
  intensity: number
  bloom: number
  duration: number
}

/** Time is supplied by the caller; the shader never uses the built-in clock. */
export class TunnelScene implements StudyScene {
  readonly settings: TunnelSettings = {
    exponent: 3, rings: 16, lanes: 8, intensity: 7.5, bloom: 0.2, duration: 8,
  }

  readonly controls = [
    this.control('exponent', '投影指数', 1, 6, 0.1),
    this.control('rings', '奥行きの配置数', 1, 160, 1),
    this.control('lanes', '角度方向の配置数', 1, 24, 1),
    this.control('intensity', '発光強度', 1, 12, 0.1),
    this.control('bloom', 'Bloom', 0, 2, 0.05),
    this.control('duration', 'ループ秒数', 2, 16, 1),
  ]

  private control(key: keyof TunnelSettings, label: string, min: number, max: number, step: number) {
    return { label, min, max, step,
      getValue: () => this.settings[key],
      setValue: (value: number) => { this.settings[key] = value },
    }
  }

  get duration(): number { return this.settings.duration }

  get bloom() { return { strength: this.settings.bloom, radius: 0.35, threshold: 1 } }

  readonly scene = new THREE.Scene()
  // The renderer updates this camera's projection for its backend coordinate system.
  // Our vertexNode supplies clip coordinates independently of that projection.
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly phase = uniform(0)
  private readonly exponent = uniform(this.settings.exponent)
  private readonly rings = uniform(this.settings.rings)
  private readonly lanes = uniform(this.settings.lanes)
  private readonly intensity = uniform(this.settings.intensity)
  private readonly webglDepth = uniform(0)
  private readonly geometry = new THREE.PlaneGeometry(1, 1, 1, 4)
  private readonly material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  private readonly mesh: THREE.InstancedMesh
  private readonly aspect = uniform(1)

  constructor() {
    this.scene.background = new THREE.Color(0x010308)

    this.material.vertexNode = Fn(() => {
      const id = float(instanceIndex)
      // Every polygon wraps as a unit. Its vertices share a single wrapped phase.
      const ring = id.div(this.lanes).floor()
      const angle = id.mod(this.lanes).div(this.lanes).mul(Math.PI * 2)
        .add(positionLocal.x.mul(0.055))
      const objectPhase = fract(ring.div(this.rings).add(this.phase))
      const vertexPhase = objectPhase.mul(positionLocal.y.mul(0.045).add(1))
      const radius = pow(vertexPhase, this.exponent).mul(2.8)
      const depth = float(1).sub(vertexPhase).clamp(0.00001, 0.99999)
      // Native clip depth: WebGPU [0,1], WebGL [-1,1]. Both map to the same Z buffer.
      const clipDepth = depth.mul(this.webglDepth.add(1)).sub(this.webglDepth)
      return vec4(cos(angle).mul(radius).div(this.aspect), sin(angle).mul(radius), clipDepth, 1)
    })()
    this.material.colorNode = vec3(0.25, 0.65, 1).mul(this.intensity)
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, 160 * 24)
    this.mesh.frustumCulled = false
    this.mesh.count = this.settings.rings * this.settings.lanes
    this.scene.add(this.mesh)
  }

  update(time: number, context: RenderContext) {
    this.aspect.value = context.width / context.height
    this.webglDepth.value = context.coordinateSystem === THREE.WebGLCoordinateSystem ? 1 : 0
    this.phase.value = ((time / this.duration) % 1 + 1) % 1
    this.exponent.value = this.settings.exponent
    this.rings.value = this.settings.rings
    this.lanes.value = this.settings.lanes
    this.intensity.value = this.settings.intensity
    this.mesh.count = this.settings.rings * this.settings.lanes
  }

  dispose() {
    this.scene.clear()
    this.mesh.dispose()
    this.geometry.dispose()
    this.material.dispose()
  }
}
