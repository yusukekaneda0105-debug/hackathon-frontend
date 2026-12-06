import { getDownloadURL, getStorage, ref, uploadBytes } from "firebase/storage";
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
