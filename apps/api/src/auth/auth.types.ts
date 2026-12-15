import type { Role } from "@liting/contracts";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
};
