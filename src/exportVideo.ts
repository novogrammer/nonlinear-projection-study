import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, canEncodeVideo } from 'mediabunny'
import { ScenePlayer } from './ScenePlayer'

export async function exportVideo(player: ScenePlayer, onProgress: (progress: number) => void) {
  const unlock = player.lockSceneForExport()
  try {
    return await encodeVideo(player, onProgress)
  } finally { unlock() }
}

async function encodeVideo(player: ScenePlayer, onProgress: (progress: number) => void) {
  const fps = 30
  const duration = player.duration
  if (!await canEncodeVideo('avc', { width: player.width, height: player.height, frameRate: fps })) {
    throw new Error('この環境ではH.264の動画出力を利用できません。')
  }
  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat(), target })
  const source = new CanvasSource(player.canvas, { codec: 'avc', quality: QUALITY_HIGH })
  output.addVideoTrack(source, { frameRate: fps })
  try {
    await output.start()
    const frameCount = Math.round(duration * fps)
    for (let frame = 0; frame < frameCount; frame++) {
      await player.renderAt(frame / fps)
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
