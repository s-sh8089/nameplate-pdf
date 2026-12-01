# nameplate-pdf

Next.js (TypeScript, SSG / `output: "export"`) を Docker 上の Node.js でホスティングする雛形。

## ローカル開発

```bash
npm install
npm run dev
```

## 合言葉

起動時に合言葉入力画面が出ます（3回間違えると15分ロック。通過後はタブを閉じるまで保持）。
合言葉そのものではなく SHA-256 ハッシュをビルド時に埋め込みます。

```bash
npm run hash -- "合言葉"   # ハッシュを表示
```

- GitHub Actions: リポジトリの Secrets に `PASSPHRASE_HASH` として登録（未設定だとデプロイは失敗します）
- ローカル: `NEXT_PUBLIC_PASSPHRASE_HASH=<hash> npm run dev`（未設定なら合言葉画面は出ません）
- Docker: `docker build --build-arg NEXT_PUBLIC_PASSPHRASE_HASH=<hash> .`

静的サイトのため、配信物の解析で回避できる「緩い対策」です。

## Docker

```bash
docker compose up --build
```

http://localhost:3000 で確認できます。

ビルド時に `next build` が `out/` へ静的ファイルを出力し、
実行ステージの Node.js (`serve`) がそれを配信します。
