import { mediaType } from "@/lib/media";

type Item = { mediaType: string; thumbnail?: string | null; imageFileId?: string | null; title: string };

export function MediaThumb({ item, style }: { item: Item; style?: React.CSSProperties }) {
  const t = mediaType(item.mediaType);
  const src = item.imageFileId ? `/api/files/${item.imageFileId}` : item.thumbnail;
  return (
    <div
      className="thumb"
      style={{ ["--tint" as string]: t.tint, backgroundImage: src ? `url("${src.replace(/"/g, "%22")}")` : undefined, ...style }}
      role="img"
      aria-label={src ? item.title : `${t.label} placeholder`}
    >
      {!src && <span aria-hidden="true">{t.emoji}</span>}
    </div>
  );
}

export function TypeChip({ id }: { id: string }) {
  const t = mediaType(id);
  return (
    <span className="chip static" style={{ ["--tint" as string]: t.tint }}>
      <span aria-hidden="true">{t.emoji}</span> {t.label}
    </span>
  );
}
