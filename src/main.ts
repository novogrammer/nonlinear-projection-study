import './style.scss'
import { TunnelScene } from './TunnelScene'
import { TorusKnotScene } from './TorusKnotScene'
import type { StudyScene } from './StudyScene'
import { ScenePlayer } from './ScenePlayer'
import { exportVideo } from './exportVideo'

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <header>NONLINEAR PROJECTION STUDY</header>
  <main>
    <section class="viewport" aria-label="シーンのプレビュー"><canvas aria-label="非線形投影のプレビュー"></canvas></section>
    <section class="controls" aria-label="投影と動画の設定">
      <label>シーン<select id="scene" disabled>
        <option value="torus-knot">Torus knot</option>
        <option value="light-tunnel">Light tunnel</option>
      </select></label>
      <fieldset id="parameters"></fieldset>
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
const sceneSelect = element<HTMLSelectElement>('scene')
const scenes = {
  'torus-knot': { create: () => new TorusKnotScene(), filename: 'nonlinear-projection-torus-knot.mp4' },
  'light-tunnel': { create: () => new TunnelScene(), filename: 'nonlinear-projection-tunnel.mp4' },
}
let activeId: keyof typeof scenes = 'torus-knot'
let scene: StudyScene = scenes[activeId].create()
const player = new ScenePlayer(document.querySelector('canvas')!, scene)
let playing = true
let exporting = false
let switching = false
let lastTime = performance.now()
let previewFrame: Promise<void> = Promise.resolve()
let downloadUrl: string | undefined

function buildControls() {
  parameters.replaceChildren()
  for (const [index, control] of scene.controls.entries()) {
    const label = document.createElement('label')
    const output = document.createElement('output')
    const input = document.createElement('input')
    input.id = `control-${index}`
    label.htmlFor = input.id
    label.append(document.createTextNode(control.label), output, input)
    input.type = 'range'
    input.min = String(control.min)
    input.max = String(control.max)
    input.step = String(control.step)
    input.value = String(control.getValue())
    output.value = input.value
    input.addEventListener('input', () => {
      control.setValue(Number(input.value))
      output.value = input.value
      player.time %= player.duration
    })
    parameters.append(label)
  }
}
buildControls()

sceneSelect.addEventListener('change', async () => {
  if (exporting || switching) return
  const nextId = sceneSelect.value as keyof typeof scenes
  if (nextId === activeId) return
  switching = true
  sceneSelect.disabled = parameters.disabled = play.disabled = exportButton.disabled = timeline.disabled = true
  try {
    await previewFrame
    const nextScene = scenes[nextId].create()
    try { player.setScene(nextScene) }
    catch (error) { nextScene.dispose(); throw error }
    scene = nextScene
    activeId = nextId
    buildControls()
    timeline.value = '0'
    element<HTMLOutputElement>('clock').value = '0.00 s'
    download.hidden = true
    if (downloadUrl) { URL.revokeObjectURL(downloadUrl); downloadUrl = undefined }
    status.textContent = ''
  } catch (error) {
    sceneSelect.value = activeId
    showError(error)
  } finally {
    lastTime = performance.now()
    switching = false
    sceneSelect.disabled = parameters.disabled = play.disabled = exportButton.disabled = timeline.disabled = false
  }
})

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
  if (!exporting && !switching) {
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
  if (switching || exporting) return
  exporting = true
  sceneSelect.disabled = parameters.disabled = play.disabled = exportButton.disabled = timeline.disabled = true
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
    download.download = scenes[activeId].filename
    download.hidden = false
    status.textContent = '書き出しが完了しました。'
  } catch (error) { showError(error) }
  finally {
    player.time = savedTime
    lastTime = performance.now()
    sceneSelect.disabled = parameters.disabled = play.disabled = exportButton.disabled = timeline.disabled = false
    exporting = false
  }
})

player.init().then(() => {
  status.textContent = '描画の準備ができました。'
  sceneSelect.disabled = play.disabled = exportButton.disabled = false
  lastTime = performance.now()
  requestAnimationFrame(preview)
}).catch(showError)
