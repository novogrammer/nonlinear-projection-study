# Nonlinear Projection Study

通常の透視投影とは異なる非線形な座標変換によって、有限のジオメトリで無限に続くような奥行き表現を探るStudyです。最初の題材として、規則的な発光ポリゴンが奥から手前へ流れるライトトンネルを実装しています。

[デモを開く](https://novogrammer.github.io/nonlinear-projection-study/)

## 起動

Node.js 22系を使用します。

```sh
npm ci
npm run dev
```

表示されたローカルURLを開きます。型チェックとビルドは `npm run build` です。

## 操作

- シーン選択でトーラスノットとライトトンネルを切り替えます。起動時はトーラスノットを表示します。
- シーンごとに投影指数、奥行き・角度方向の配置数、発光強度、Bloom、ループ秒数を調整できます。
- 一時停止と再生位置スライダーで、任意の時刻を表示できます。
- 「MP4を書き出す」で1ループ分を生成し、完了後のリンクから保存できます。
- 出力は720×720、30fps、音声なしです。書き出し中は設定・再生操作を停止します。

## 現在の実装

- `src/TorusKnotScene.ts`：同じトンネル配置の立体、AmbientLightとDirectionalLight、深度による重なり。
- `src/TunnelScene.ts`：TSL、InstancedMesh、独自のクリップ空間出力、HDRカラー、ループ秒数とBloomの設定。
- `src/StudyScene.ts`：シーンの更新・設定・リソース解放の共通インターフェース。
- `src/ScenePlayer.ts`：canvas、WebGPURenderer、描画パス、描画ループとシーン切り替え。
- `src/main.ts`：設定、再生、一時停止、時刻指定、書き出しUI。
- `src/exportVideo.ts`：MediaBunnyによるフレーム単位のMP4出力。

詳しい仕様・調整値・確認状況は次の文書にまとめています。

- [共通仕様](docs/spec.md)：再生、シーン切り替え、動画出力、共通処理の構成。
- [トーラスノット](docs/scenes/torus-knot.md)：立体の配置、ライティング、深度、調整値。
- [ライトトンネル](docs/scenes/light-tunnel.md)：投影、配置、発光、Bloom、調整値、実験課題。

トーラスノットとライトトンネルの2シーンを実装しています。文書では、合意した方針と現在の実装方法・未確認事項を区別しています。

`references/` は `.gitkeep` 以外Git管理対象外です。GitHub Pagesのワークフローは `main` へのpushで実行されます。
