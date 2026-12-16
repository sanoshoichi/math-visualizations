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
