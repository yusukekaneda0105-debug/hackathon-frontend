import { getBlob, getDownloadURL, getStorage, ref, uploadBytes } from "firebase/storage";
import { firebaseApp, firebaseAuth } from "./config";
const MAX_SIZE=5*1024*1024;
const TYPES=["image/jpeg","image/png","image/webp"];
export async function uploadProductPhoto(file:File):Promise<string>{
 if(!firebaseApp||!firebaseAuth?.currentUser)throw new Error("ログイン状態を確認できません。");
 if(!TYPES.includes(file.type)||file.size>MAX_SIZE)throw new Error("写真はJPEG・PNG・WebP形式、5MB以下にしてください。");
 const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
 const object=ref(getStorage(firebaseApp),"product-photos/"+firebaseAuth.currentUser.uid+"/"+crypto.randomUUID()+"."+ext);
 await uploadBytes(object,file,{contentType:file.type});
 return getDownloadURL(object);
}

// ---- スキル画像（docs/API_CONTRACT.md「スキル画像」、docs/SKILL_IMAGE_STORAGE.md） ----
// skill-photos/{出品者UID}/{UUID}.{拡張子} に新しいパスでアップロードし、URL ではなくパス（fullPath）を API に送る。
// 取得はログイン中に getBlob で行い、ブラウザ内のオブジェクト URL で表示する（共有トークン付き URL は使わない）。
// スキル用の Storage ルールが未反映の環境では、アップロード・取得とも権限エラーになる。

/** スキル写真をアップロードして、API に送る image_path を返す */
export async function uploadSkillPhoto(file: File): Promise<string> {
  if (!firebaseApp || !firebaseAuth?.currentUser) throw new Error("ログイン状態を確認できません。");
  if (!TYPES.includes(file.type) || file.size > MAX_SIZE) throw new Error("写真はJPEG・PNG・WebP形式、5MB以下にしてください。");
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const object = ref(getStorage(firebaseApp), "skill-photos/" + firebaseAuth.currentUser.uid + "/" + crypto.randomUUID() + "." + ext);
  await uploadBytes(object, file, { contentType: file.type });
  return object.fullPath;
}

/** スキル写真を取得してオブジェクト URL を返す。不要になったら URL.revokeObjectURL で解放する。 */
export async function loadSkillPhoto(imagePath: string): Promise<string> {
  if (!firebaseApp || !firebaseAuth?.currentUser) throw new Error("ログインしていません。");
  const blob = await getBlob(ref(getStorage(firebaseApp), imagePath));
  return URL.createObjectURL(blob);
}
