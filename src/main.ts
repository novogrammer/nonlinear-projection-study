import './style.scss'
import { TunnelScene } from './TunnelScene'
import { ScenePlayer } from './ScenePlayer'
import { exportVideo } from './exportVideo'

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <header><span>NONLINEAR PROJECTION STUDY</span><span>01 / LIGHT TUNNEL</span></header>
  <main>
    <section class="viewport" aria-label="トンネルのプレビュー"><canvas aria-label="非線形投影によるライトトンネル"></canvas></section>
    <section class="controls" aria-label="投影と動画の設定">
      <div class="intro"><h1>Light tunnel</h1><p>有限のポリゴンから、無限に続く奥行きを。</p></div>
      <fieldset id="parameters">
        <label>投影指数 <output id="exponent-value"></output><input id="exponent" type="range" min="1" max="6" step="0.1"></label>
        <label>奥行きの配置数 <output id="rings-value"></output><input id="rings" type="range" min="1" max="160" step="1"></label>
        <label>角度方向の配置数 <output id="lanes-value"></output><input id="lanes" type="range" min="1" max="24" step="1"></label>
        <label>発光強度 <output id="intensity-value"></output><input id="intensity" type="range" min="1" max="12" step="0.1"></label>
        <label>Bloom <output id="bloom-value"></output><input id="bloom" type="range" min="0" max="2" step="0.05"></label>
        <label>ループ秒数 <output id="duration-value"></output><input id="duration" type="range" min="2" max="16" step="1"></label>
      </fieldset>
      <div class="transport"><button id="play" disabled>一時停止</button><output id="clock">0.00 s</output></div>
      <label class="timeline">再生位置<input id="timeline" type="range" min="0" max="1" step="0.0001" value="0" aria-label="ループ内の再生位置"></label>
      <button id="export" disabled>MP4を書き出す</button>
      <p class="caption">720 × 720 / 30 fps / 音声なし</p>
      <p id="status" role="status" aria-live="polite">描画を準備しています…</p>
      <a id="download" hidden>MP4をダウンロード</a>
    </section>
  </main>`

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const play = element<HTMLButtonElement>('play')
const exportButton = element<HTMLButtonElement>('export')
const parameters = element<HTMLFieldSetElement>('parameters')
const timeline = element<HTMLInputElement>('timeline')
const status = element<HTMLParagraphElement>('status')
const download = element<HTMLAnchorElement>('download')
const scene = new TunnelScene()
const player = new ScenePlayer(document.querySelector('canvas')!, scene)
const settings = scene.settings
let playing = true
let exporting = false
let lastTime = performance.now()
let previewFrame: Promise<void> = Promise.resolve()
let downloadUrl: string | undefined

for (const key of Object.keys(settings) as (keyof typeof settings)[]) {
  const input = element<HTMLInputElement>(key)
  const output = element<HTMLOutputElement>(`${key}-value`)
  input.value = String(settings[key])
  output.value = input.value
  input.addEventListener('input', () => {
    settings[key] = Number(input.value)
    output.value = input.value
    player.time %= player.duration
  })
}

function updatePlay() { play.textContent = playing ? '一時停止' : '再生' }
play.addEventListener('click', () => { playing = !playing; updatePlay() })
timeline.addEventListener('input', () => {
  playing = false
  player.time = Number(timeline.value) * player.duration
  updatePlay()
})

async function preview(now: number) {
  const delta = (now - lastTime) / 1000
  lastTime = now
  if (!exporting) {
    if (playing) player.time = (player.time + delta) % player.duration
    timeline.value = String(player.time / player.duration)
    element<HTMLOutputElement>('clock').value = `${player.time.toFixed(2)} s`
    try {
      previewFrame = player.renderAt(player.time)
      await previewFrame
    } catch (error) { showError(error); return }
  }
  requestAnimationFrame(preview)
}

function showError(error: unknown) {
  console.error(error)
  status.textContent = error instanceof Error ? error.message : String(error)
}

exportButton.addEventListener('click', async () => {
  exporting = true
  parameters.disabled = play.disabled = exportButton.disabled = timeline.disabled = true
  download.hidden = true
  const savedTime = player.time
  try {
    await previewFrame
    status.textContent = 'MP4の書き出しを準備しています…'
    const blob = await exportVideo(player, (progress) => {
      status.textContent = `MP4を書き出しています… ${Math.round(progress * 100)}%`
    })
    if (downloadUrl) URL.revokeObjectURL(downloadUrl)
    downloadUrl = URL.createObjectURL(blob)
    download.href = downloadUrl
    download.download = 'nonlinear-projection-tunnel.mp4'
    download.hidden = false
    status.textContent = '書き出しが完了しました。'
  } catch (error) { showError(error) }
  finally {
    player.time = savedTime
    lastTime = performance.now()
    parameters.disabled = play.disabled = exportButton.disabled = timeline.disabled = false
    exporting = false
  }
})

player.init().then(() => {
  status.textContent = '描画の準備ができました。'
  play.disabled = exportButton.disabled = false
  lastTime = performance.now()
  requestAnimationFrame(preview)
}).catch(showError)
