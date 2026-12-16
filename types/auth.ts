export type UserRole = "GUEST" | "ASN" | "ADMIN";

export interface AuthSession {
  authenticated: boolean;
  username: string;
  role: UserRole;
  expiresAt?: number;
}
