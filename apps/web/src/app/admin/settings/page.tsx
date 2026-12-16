"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Form, Input, message } from "antd";
import {
  bilibiliSourcesSchema,
  defaultSupportCenterConfig,
  supportCenterSchema,
} from "@liting/contracts";
import { useEffect, useState } from "react";
import { memorialTitle } from "@/lib/memorial";
import { adminFetch } from "@/lib/admin";
import { SupportCenterSettings } from "@/components/SupportCenterSettings";

type Setting = {
  value: Record<string, unknown>;
  isPublic: boolean;
  updatedAt?: string;
};

export default function AdminSettingsPage() {
  const client = useQueryClient();
  const [stageSources, setStageSources] = useState("[]");
  const [videoSources, setVideoSources] = useState("[]");
  const settings = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => adminFetch<Record<string, Setting>>("/admin/settings"),
  });
  const current =
    (settings.data?.activeTopic?.value?.activeTopic as string | undefined) ||
    "team-sii-promotion";
  const storedSupportCenter = supportCenterSchema.safeParse(
    settings.data?.supportCenter?.value,
  );
  const supportCenter = storedSupportCenter.success
    ? storedSupportCenter.data
    : defaultSupportCenterConfig;

  useEffect(() => {
    const value = settings.data?.bilibiliSources?.value;
    if (!value) return;
    setStageSources(JSON.stringify(value.stages || [], null, 2));
    setVideoSources(JSON.stringify(value.videos || [], null, 2));
  }, [settings.data?.bilibiliSources?.updatedAt]);

  const saveTopic = useMutation({
    mutationFn: (slug: string) =>
      adminFetch("/admin/settings/activeTopic", {
        method: "PUT",
        body: JSON.stringify({ value: { activeTopic: slug }, isPublic: true }),
      }),
    onSuccess: () => {
      message.success("常规专题设置已更新");
      client.invalidateQueries({ queryKey: ["admin-settings"] });
    },
    onError: (error) => message.error(error.message),
  });

  const saveSources = useMutation({
    mutationFn: async () => {
      let stages: unknown;
      let videos: unknown;
      try {
        stages = JSON.parse(stageSources);
        videos = JSON.parse(videoSources);
      } catch {
        throw new Error("来源配置不是有效的 JSON");
      }
      const value = bilibiliSourcesSchema.parse({ stages, videos });
      return adminFetch("/admin/settings/bilibiliSources", {
        method: "PUT",
        body: JSON.stringify({ value, isPublic: false }),
      });
    },
    onSuccess: () => {
      message.success("B 站来源配置已保存");
      client.invalidateQueries({ queryKey: ["admin-settings"] });
    },
    onError: (error) => message.error(error.message),
  });

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <p>站点设置</p>
          <h1>站点配置</h1>
          <span>专题入口与 B 站内容同步来源。只有管理员能修改此处。</span>
        </div>
      </div>
      <Alert
        type="info"
        showIcon
        title="纪念专题入口"
        description={`首页、唱片菜单和页尾固定展示「${memorialTitle}」。此设置仅用于常规专题数据。`}
        className="admin-alert"
      />
      <SupportCenterSettings
        key={settings.data?.supportCenter?.updatedAt || "default-support-center"}
        initialValue={supportCenter}
      />
      <Card title="常规专题设置" className="admin-settings-card">
        <Form
          layout="vertical"
          initialValues={{ activeTopic: current }}
          key={current}
          onFinish={(values) => saveTopic.mutate(values.activeTopic)}
        >
          <Form.Item
            name="activeTopic"
            label="已发布专题的 slug"
            rules={[
              {
                required: true,
                pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
              },
            ]}
          >
            <Input placeholder="team-sii-promotion" />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            loading={saveTopic.isPending}
          >
            保存设置
          </Button>
        </Form>
      </Card>
      <Card title="B 站内容来源配置" className="admin-settings-card">
        <Alert
          type="info"
          showIcon
          title="来源在数据库中维护，不再写进同步脚本"
          description="保存后会在下次同步时生效。已经同步的内容仍可在「内容与发布」中逐条编辑；移除来源不会自动删除已入库内容。"
          className="admin-alert"
        />
        <div className="admin-form-row">
          <div>
            <label className="stage-settings-label" htmlFor="stage-sources">
              舞台直拍来源 · stages
            </label>
            <Input.TextArea
              id="stage-sources"
              value={stageSources}
              onChange={(event) => setStageSources(event.target.value)}
              rows={20}
              className="json-editor"
            />
          </div>
          <div>
            <label className="stage-settings-label" htmlFor="video-sources">
              切片与直播回放来源 · videos
            </label>
            <Input.TextArea
              id="video-sources"
              value={videoSources}
              onChange={(event) => setVideoSources(event.target.value)}
              rows={20}
              className="json-editor"
            />
          </div>
        </div>
        <div className="admin-editor-actions">
          <span>
            支持的 stage kind：season、series、collection、supplemental；video
            kind：collection、series。可用 enabled 控制是否参与同步。
          </span>
          <Button
            type="primary"
            loading={saveSources.isPending}
            onClick={() => saveSources.mutate()}
          >
            保存来源配置
          </Button>
        </div>
      </Card>
    </div>
  );
}
