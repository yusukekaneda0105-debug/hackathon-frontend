# 商品画像の保存設定

選択した画像は Firebase Storage に保存し、返された URL を商品の image_url として API に登録します。

1. UTTC Firebase プロジェクトの Firebase Console で Storage を開き、必要ならバケットを作成します。
2. バケットの Rules に firebase.storage.rules の内容を設定して公開します。このルールでは写真の閲覧は公開、アップロードはログイン中の本人だけに限定します。
3. .env.local と Vercel の Preview / Production に VITE_FIREBASE_STORAGE_BUCKET を追加します（Firebase Web アプリ設定の storageBucket の値）。
4. 写真付き商品を出品し、一覧と詳細で表示されることを確認します。

Storage の作成・保存には UTTC GCP プロジェクトの料金が発生する場合があります。料金負担・請求先を確認してから有効化してください。Storage が未設定の場合、画像なしの出品は引き続き利用できます。
