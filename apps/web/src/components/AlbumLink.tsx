"use client";

import Link from "next/link";
import { createContext, useContext, type ComponentProps } from "react";

export const AlbumNavigation = createContext<((href: string) => void) | null>(null);

export default function AlbumLink({
  href,
  ...props
}: Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string }) {
  const navigate = useContext(AlbumNavigation);
  return (
    <Link
      prefetch={false}
      {...props}
      href={href}
      onNavigate={(event) => {
        if (!navigate) return;
        event.preventDefault();
        navigate(href);
      }}
    />
  );
}
