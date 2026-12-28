import type { Role } from "@liting/contracts";

export type AuthUser = {
  id: string;
  email: string | null;
  name: string;
  role: Role;
  mustChangePassword: boolean;
};

export function toAuthUser(user: AuthUser): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
}
