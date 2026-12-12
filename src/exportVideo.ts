import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, canEncodeVideo } from 'mediabunny'
import { TunnelScene, settings } from './TunnelScene'

export async function exportVideo(scene: TunnelScene, onProgress: (progress: number) => void) {
  const fps = 30
  const duration = settings.duration
  if (!await canEncodeVideo('avc', { width: scene.width, height: scene.height, frameRate: fps })) {
    throw new Error('この環境ではH.264の動画出力を利用できません。')
  }
  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat(), target })
  const source = new CanvasSource(scene.canvas, { codec: 'avc', quality: QUALITY_HIGH })
  output.addVideoTrack(source, { frameRate: fps })
  try {
    await output.start()
    const frameCount = Math.round(duration * fps)
    for (let frame = 0; frame < frameCount; frame++) {
      await scene.renderAt(frame / fps)
      await source.add(frame / fps, 1 / fps)
      onProgress((frame + 1) / frameCount)
    }
    source.close()
    await output.finalize()
    if (!target.buffer) throw new Error('動画データを生成できませんでした。')
    return new Blob([target.buffer], { type: 'video/mp4' })
  } catch (error) {
    await output.cancel().catch(() => {})
    throw error
  }
}
