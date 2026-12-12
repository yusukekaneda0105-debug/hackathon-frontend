# 商品画像の保存設定

選択した画像は Firebase Storage に保存し、返された URL を商品の image_url として API に登録します。

1. UTTC Firebase プロジェクトの Firebase Console で Storage を開き、必要ならバケットを作成します。
2. バケットの Rules に firebase.storage.rules の内容を設定して公開します。このルールでは写真の閲覧は公開、アップロードはログイン中の本人だけに限定します。
3. .env.local と Vercel の Preview / Production に VITE_FIREBASE_STORAGE_BUCKET を追加します（Firebase Web アプリ設定の storageBucket の値）。
4. 写真付き商品を出品し、一覧と詳細で表示されることを確認します。

## スキル写真の保存設定

スキル写真は `skill-photos/{出品者UID}/{UUID}.{拡張子}` に保存し、URL ではなくパスをスキルの `image_path` として API に登録します。表示はログイン中に Firebase Storage SDK の `getBlob` で取得します（共有トークン付き URL は使いません）。Storage ルールに `skill-photos` の許可がないと、既定で拒否されるため、写真付きのスキル出品は「写真を保存できませんでした」となります。

firebase.storage.rules の `match /skill-photos/{uid}/{fileName}` ブロックの内容は次のとおりです。商品写真（`product-photos`）のルールと公開範囲は変えていません。

- 閲覧：ログイン中のユーザーだけ。
- アップロード：ログイン中の本人の UID のパスだけ。JPEG・PNG・WebP、5MB以下。

適用手順：

1. 商品写真と同じ Firebase プロジェクト・同じバケットで、Firebase Console の Storage > Rules を開きます。
2. 現在公開中のルールを控えてから、firebase.storage.rules の内容（`product-photos` と `skill-photos` の両方のブロック）に置き換えます。Console 上で別途追加したルールがある場合は、消さないように統合してください。
3. Console の Rules Playground で次を確認してから公開します。
   - ログイン中のユーザーが自分の UID の `skill-photos/{UID}/test.jpg` に `image/jpeg`・5MB以下で作成できる。
   - 他人の UID のパスへの作成、未ログインでの読み取り、画像以外の Content-Type が拒否される。
   - `product-photos` の既存の動作（誰でも閲覧、本人だけアップロード）が変わっていない。
4. 公開後、写真付きのスキルを出品し、一覧と詳細で写真が表示されることを確認します。

`VITE_FIREBASE_STORAGE_BUCKET` が `.env.local` と Vercel の Preview / Production に設定されている必要があります（商品写真と共通）。値は Firebase Web アプリ設定の `storageBucket` で確認できます。スキル写真の取得（`getBlob`）がブラウザで失敗する場合は、対象バケットの CORS 設定も確認してください。

Storage の作成・保存には UTTC GCP プロジェクトの料金が発生する場合があります。料金負担・請求先を確認してから有効化してください。Storage が未設定の場合、画像なしの出品は引き続き利用できます。
