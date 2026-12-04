import { customAlphabet } from "nanoid";

export const newId = customAlphabet("0123456789abcdefghijklmnopqrstuvwxyz", 14);
/** Short, readable invite codes (no 0/O/1/l confusion). */
export const newInviteCode = customAlphabet("23456789ABCDEFGHJKLMNPQRSTUVWXYZ", 8);
