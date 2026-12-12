import * as THREE from 'three/webgpu'
import { Fn, cos, sin, float, fract, instanceIndex, pass, positionLocal, pow, uniform, vec3, vec4 } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'

export interface TunnelSettings {
  exponent: number
  rings: number
  lanes: number
  intensity: number
  bloom: number
  duration: number
}

/** Time is supplied by the caller; the shader never uses the built-in clock. */
export class TunnelScene {
  readonly settings: TunnelSettings = {
    exponent: 3, rings: 16, lanes: 8, intensity: 7.5, bloom: 0.2, duration: 8,
  }

  get duration(): number { return this.settings.duration }

  readonly canvas: HTMLCanvasElement
  readonly width = 720
  readonly height = 720
  readonly renderer: THREE.WebGPURenderer
  private readonly scene = new THREE.Scene()
  // The renderer updates this camera's projection for its backend coordinate system.
  // Our vertexNode supplies clip coordinates independently of that projection.
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly phase = uniform(0)
  private readonly exponent = uniform(this.settings.exponent)
  private readonly rings = uniform(this.settings.rings)
  private readonly lanes = uniform(this.settings.lanes)
  private readonly intensity = uniform(this.settings.intensity)
  private readonly webglDepth = uniform(0)
  private readonly geometry = new THREE.PlaneGeometry(1, 1, 1, 4)
  private readonly material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  private readonly mesh: THREE.InstancedMesh
  private readonly pipeline: THREE.RenderPipeline
  private readonly glow
  private request?: { time: number; resolve: () => void; reject: (error: unknown) => void }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true })
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(this.width, this.height, false)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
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
      return vec4(cos(angle).mul(radius).div(this.width / this.height), sin(angle).mul(radius), clipDepth, 1)
    })()
    this.material.colorNode = vec3(0.25, 0.65, 1).mul(this.intensity)
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, 160 * 24)
    this.mesh.frustumCulled = false
    this.mesh.count = this.settings.rings * this.settings.lanes
    this.scene.add(this.mesh)

    const scenePass = pass(this.scene, this.camera)
    const color = scenePass.getTextureNode('output')
    this.glow = bloom(color, this.settings.bloom, 0.35, 1)
    this.pipeline = new THREE.RenderPipeline(this.renderer)
    this.pipeline.outputNode = color.add(this.glow)
  }

  async init() {
    await this.renderer.init()
    this.webglDepth.value = this.renderer.coordinateSystem === THREE.WebGLCoordinateSystem ? 1 : 0
    await this.renderer.setAnimationLoop(() => {
      const request = this.request
      if (!request) return
      this.request = undefined
      try {
        this.phase.value = ((request.time / this.settings.duration) % 1 + 1) % 1
        this.exponent.value = this.settings.exponent
        this.rings.value = this.settings.rings
        this.lanes.value = this.settings.lanes
        this.intensity.value = this.settings.intensity
        this.glow.strength.value = this.settings.bloom
        this.mesh.count = this.settings.rings * this.settings.lanes
        this.pipeline.render()
        request.resolve()
      } catch (error) {
        request.reject(error)
      }
    })
  }

  renderAt(time: number): Promise<void> {
    if (this.request) return Promise.reject(new Error('前のフレームの描画が完了していません。'))
    return new Promise((resolve, reject) => { this.request = { time, resolve, reject } })
  }
}
