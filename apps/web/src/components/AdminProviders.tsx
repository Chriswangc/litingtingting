"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConfigProvider } from "antd";
import { useState } from "react";

export function AdminProviders({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } }));
  return (
    <QueryClientProvider client={client}>
      <ConfigProvider
        theme={{
          token: {
            colorPrimary: "#245fce",
            colorInfo: "#245fce",
            colorSuccess: "#237657",
            colorWarning: "#b86518",
            colorError: "#be3d3d",
            colorText: "#18232c",
            colorTextSecondary: "#68757e",
            colorBorder: "#ddd9d0",
            colorBorderSecondary: "#ece8df",
            colorBgContainer: "#fffdfa",
            colorBgLayout: "#f3f1eb",
            borderRadius: 12,
            borderRadiusLG: 16,
            controlHeight: 44,
            fontFamily: '"Hanken Grotesk", "PingFang SC", "Microsoft YaHei", sans-serif',
          },
          components: {
            Button: { primaryShadow: "none", defaultShadow: "none" },
          },
        }}
      >
        {children}
      </ConfigProvider>
    </QueryClientProvider>
  );
}
