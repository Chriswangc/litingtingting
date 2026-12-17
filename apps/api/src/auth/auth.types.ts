import type { Role } from "@liting/contracts";

export type AuthUser = {
  id: string;
  email: string | null;
  name: string;
  role: Role;
};
