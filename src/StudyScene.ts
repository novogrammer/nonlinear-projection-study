import type { Camera, CoordinateSystem, Scene } from 'three/webgpu'

export interface RenderContext {
  width: number
  height: number
  coordinateSystem: CoordinateSystem
}

export interface StudyScene {
  readonly scene: Scene
  readonly camera: Camera
  readonly duration: number
  readonly bloom: { strength: number; radius: number; threshold: number }
  update(time: number, context: RenderContext): void
  dispose(): void
}
