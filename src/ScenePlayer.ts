import * as THREE from 'three/webgpu'
import { pass } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import type { StudyScene } from './StudyScene'

/** One canvas and renderer, shared by preview and export across scenes. */
export class ScenePlayer {
  readonly canvas: HTMLCanvasElement
  readonly width = 720
  readonly height = 720
  time = 0
  private readonly renderer: THREE.WebGPURenderer
  private readonly pipeline: THREE.RenderPipeline
  private activeScene: StudyScene
  private scenePass
  private glow
  private request?: { time: number; resolve: () => void; reject: (error: unknown) => void }
  private exportLocked = false
  private disposed = false

  get duration() { return this.activeScene.duration }

  constructor(canvas: HTMLCanvasElement, scene: StudyScene) {
    this.canvas = canvas
    this.activeScene = scene
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true })
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(this.width, this.height, false)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.pipeline = new THREE.RenderPipeline(this.renderer)
    const { scenePass, glow, output } = this.createPasses(scene)
    this.scenePass = scenePass
    this.glow = glow
    this.pipeline.outputNode = output
  }

  private createPasses(scene: StudyScene) {
    const scenePass = pass(scene.scene, scene.camera)
    const color = scenePass.getTextureNode('output')
    const settings = scene.bloom
    const glow = bloom(color, settings.strength, settings.radius, settings.threshold)
    return { scenePass, glow, output: color.add(glow) }
  }

  setScene(scene: StudyScene) {
    if (this.disposed) throw new Error('プレイヤーは破棄されています。')
    if (this.exportLocked || this.request) throw new Error('描画・動画出力中はシーンを切り替えられません。')
    if (scene === this.activeScene) return
    const next = this.createPasses(scene)
    this.glow.dispose()
    this.scenePass.dispose()
    this.activeScene.dispose()
    this.activeScene = scene
    this.scenePass = next.scenePass
    this.glow = next.glow
    this.pipeline.outputNode = next.output
    this.pipeline.needsUpdate = true
    this.time = 0
  }

  /** Keep the scene fixed through the finalization of the output file. */
  lockSceneForExport() {
    if (this.disposed) throw new Error('プレイヤーは破棄されています。')
    if (this.exportLocked) throw new Error('動画はすでに出力中です。')
    this.exportLocked = true
    return () => { this.exportLocked = false }
  }

  async init() {
    await this.renderer.init()
    await this.renderer.setAnimationLoop(() => {
      const request = this.request
      if (!request) return
      this.request = undefined
      try {
        this.activeScene.update(request.time, {
          width: this.width, height: this.height, coordinateSystem: this.renderer.coordinateSystem,
        })
        const settings = this.activeScene.bloom
        this.glow.strength.value = settings.strength
        this.glow.radius.value = settings.radius
        this.glow.threshold.value = settings.threshold
        this.pipeline.render()
        request.resolve()
      } catch (error) { request.reject(error) }
    })
  }

  renderAt(time: number): Promise<void> {
    if (this.disposed) return Promise.reject(new Error('プレイヤーは破棄されています。'))
    if (this.request) return Promise.reject(new Error('前のフレームの描画が完了していません。'))
    return new Promise((resolve, reject) => { this.request = { time, resolve, reject } })
  }

  async dispose() {
    if (this.disposed) return
    if (this.exportLocked) throw new Error('動画出力中はプレイヤーを破棄できません。')
    this.disposed = true
    this.request?.reject(new Error('描画が完了する前にプレイヤーが破棄されました。'))
    this.request = undefined
    await this.renderer.setAnimationLoop(null)
    this.glow.dispose()
    this.scenePass.dispose()
    this.pipeline.dispose()
    this.activeScene.dispose()
    await this.renderer.dispose()
  }
}
