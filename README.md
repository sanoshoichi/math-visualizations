# 数学の可視化

微分幾何学、相対論、情報幾何学、[統計学（統計検定準1級・1級）](statistics/)を図と数式で学ぶ静的サイトです。[公開サイト](https://sanoshoichi.github.io/math-visualizations/)

## 教材の編集と確認

[品質基準](docs/QUALITY.md) に沿って編集します。Node.js 24 で以下を実行すると、内部リンク、KaTeX、教材スクリプト、代表的な操作と数値を検証できます。

    npm ci
    npm test

ブラウザで手元のページを読む場合は、リポジトリ直下で python -m http.server 8000 を実行します。

- [全ページの監査記録](docs/AUDIT.md)
- [現時点の検証限界](IMPOSSIBLE.md)
- [今後の提案](docs/ROADMAP.md)

### 確率・分布と近似の解説動画

日本語の音声解説と字幕付きの短い動画です。動画・ポスター・字幕を作り直すには、Pillow、FFmpeg（libx264）、Noto Sans CJK、pyopenjtalk-plus を用意し、次を実行します。

    python scripts/render-binomial-video.py statistics/pre-1/probability/media

Noto Sans CJK の場所が既定と異なる場合は `--fonts` を指定してください。チャプター本文に文字版があります。

### 統計学の音声付き解説動画

統計検定1級の本編9章と基礎・補講6章に、日本語合成音声付きの短い解説を収録しています。動画はMP4（H.264/AAC）でサイト内に置き、開いただけでは先読みや自動再生をしません。各動画の横から文字版も開けます。

内容と読み上げ原稿は `statistics/grade-1/video-scripts.json` にあります。FFmpeg、Noto Sans CJK（Regular/Bold）、Pillow、SciPy、pyopenjtalk-plus を用意した上で、`python scripts/render-grade1-videos.py` を実行すると不足分を再生成できます。例：`python scripts/render-grade1-videos.py --one probability/normal --force`。
