import { initials } from "@/lib/format";

type U = { name: string; avatarFileId?: string | null; accentColor?: string | null };

export function Avatar({ user, size = 36 }: { user: U; size?: number }) {
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, fontSize: size * 0.38, ["--av" as string]: user.accentColor ?? undefined }}
      title={user.name}
    >
      {user.avatarFileId ? <img src={`/api/files/${user.avatarFileId}`} alt="" /> : initials(user.name)}
    </span>
  );
}

export function AvatarStack({ users, size = 28, max = 5 }: { users: (U & { id: string })[]; size?: number; max?: number }) {
  return (
    <span className="avatars" aria-label={users.map((u) => u.name).join(", ")}>
      {users.slice(0, max).map((u) => (
        <Avatar key={u.id} user={u} size={size} />
      ))}
      {users.length > max && (
        <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.36, ["--av" as string]: "#F3EDE3" }}>
          +{users.length - max}
        </span>
      )}
    </span>
  );
}
