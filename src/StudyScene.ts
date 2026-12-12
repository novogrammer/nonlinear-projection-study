import type { Camera, CoordinateSystem, Scene } from 'three/webgpu'

export interface SceneControl {
  label: string
  min: number
  max: number
  step: number
  getValue(): number
  setValue(value: number): void
}

export interface RenderContext {
  width: number
  height: number
  coordinateSystem: CoordinateSystem
}

export interface StudyScene {
  readonly controls: readonly SceneControl[]
  readonly scene: Scene
  readonly camera: Camera
  readonly duration: number
  readonly bloom: { strength: number; radius: number; threshold: number }
  update(time: number, context: RenderContext): void
  dispose(): void
}
