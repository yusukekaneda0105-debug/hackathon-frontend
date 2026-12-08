import { useEffect, useState } from "react";
import { loadSkillPhoto } from "../../firebase/storage";

type Props = {
  imagePath: string | null;
  /** 画像の取得にはログインが必要（Storage ルール案）。未ログインなら取得せず「写真なし」 */
  signedIn: boolean;
  className?: string;
};

/** スキルの写真。画像がない・取得できない（権限・ルール未反映など）ときは「写真なし」を出す。 */
export default function SkillPhoto({ imagePath, signedIn, className = "" }: Props) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    setUrl(null);
    if (!imagePath || !signedIn) return;
    let cancelled = false;
    let created: string | null = null;
    loadSkillPhoto(imagePath)
      .then((objectUrl) => {
        if (cancelled) { URL.revokeObjectURL(objectUrl); return; }
        created = objectUrl;
        setUrl(objectUrl);
      })
      .catch(() => { /* 取得できない場合は「写真なし」のまま */ });
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [imagePath, signedIn]);

  return (
    <span className={"skill-photo " + className}>
      {url ? <img src={url} alt="" /> : <span className="photo-empty">写真なし</span>}
    </span>
  );
}
