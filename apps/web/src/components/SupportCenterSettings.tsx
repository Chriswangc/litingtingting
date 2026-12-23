"use client";

import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  PlusOutlined,
  SaveOutlined,
} from "@ant-design/icons";
import {
  supportCenterPlatforms,
  supportCenterSchema,
  type SupportCenterAccount,
  type SupportCenterConfig,
} from "@liting/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  Select,
  Space,
  Switch,
  Tag,
  message,
} from "antd";
import { adminFetch } from "@/lib/admin";

const groupMeta = [
  { id: "fanclub", label: "应援会媒体矩阵", index: "01" },
  { id: "idol", label: "偶像媒体矩阵", index: "02" },
] as const;

function newAccount(): SupportCenterAccount {
  return {
    id: crypto.randomUUID(),
    platform: "WEIBO",
    name: "",
    handle: "",
    url: "",
    note: "",
    isPrimary: false,
    checkedAt: new Date().toISOString().slice(0, 10),
    enabled: true,
  };
}

function AccountList({
  groupIndex,
  groupTitle,
}: {
  groupIndex: number;
  groupTitle: string;
}) {
  const form = Form.useFormInstance();

  return (
    <Form.List name={["groups", groupIndex, "accounts"]}>
      {(fields, { add, remove, move }) => (
        <div className="support-admin-accounts">
          <div className="support-admin-list-head">
            <div>
              <strong>{groupTitle}</strong>
              <span>数组顺序就是前台展示顺序；一号链接每组最多设置一个。</span>
            </div>
            <Button icon={<PlusOutlined />} onClick={() => add(newAccount())}>
              添加账号
            </Button>
          </div>
          {!fields.length && (
            <div className="support-admin-empty">
              还没有账号。添加后会按平台校验网址或 QQ 群号，保存后可立即在前台查看。
            </div>
          )}
          {fields.map((field, index) => (
            <div className="support-admin-account" key={field.key}>
              <div className="support-admin-account-head">
                <Space wrap>
                  <Tag>{String(index + 1).padStart(2, "0")}</Tag>
                  <strong>第 {index + 1} 个公开账号</strong>
                </Space>
                <Space wrap>
                  <Button
                    aria-label="上移账号"
                    disabled={index === 0}
                    icon={<ArrowUpOutlined />}
                    onClick={() => move(index, index - 1)}
                  />
                  <Button
                    aria-label="下移账号"
                    disabled={index === fields.length - 1}
                    icon={<ArrowDownOutlined />}
                    onClick={() => move(index, index + 1)}
                  />
                  <Button
                    danger
                    icon={<DeleteOutlined />}
                    onClick={() => remove(field.name)}
                  >
                    移除
                  </Button>
                </Space>
              </div>
              <div className="admin-form-row">
                <Form.Item
                  name={[field.name, "platform"]}
                  label="平台"
                  rules={[{ required: true, message: "请选择平台" }]}
                >
                  <Select
                    options={supportCenterPlatforms.map((platform) => ({
                      label: platform.label,
                      value: platform.value,
                    }))}
                  />
                </Form.Item>
                <Form.Item
                  name={[field.name, "name"]}
                  label="账号显示名"
                  rules={[
                    {
                      required: true,
                      whitespace: true,
                      message: "填写账号显示名",
                    },
                  ]}
                >
                  <Input placeholder="例如：李婷应援会" />
                </Form.Item>
              </div>
              <div className="admin-form-row">
                <Form.Item
                  name={[field.name, "handle"]}
                  label="账号 ID / QQ 群号"
                  extra="普通账号可填写 UID、@ 名称或空间标识；QQ 群只填写数字群号。"
                  rules={[
                    { max: 80, message: "账号标识不能超过 80 个字符" },
                    {
                      validator: async (_, value) => {
                        const platform = form.getFieldValue([
                          "groups",
                          groupIndex,
                          "accounts",
                          field.name,
                          "platform",
                        ]);
                        if (
                          platform === "QQ_GROUP" &&
                          !/^\d{5,15}$/.test(String(value || ""))
                        ) {
                          throw new Error("QQ 群号须为 5 至 15 位数字");
                        }
                      },
                    },
                  ]}
                >
                  <Input placeholder="例如：961957039 或 8247662344" />
                </Form.Item>
                <Form.Item
                  name={[field.name, "checkedAt"]}
                  label="核对日期"
                  rules={[
                    { required: true, message: "填写核对日期" },
                    {
                      pattern: /^\d{4}-\d{2}-\d{2}$/,
                      message: "使用 YYYY-MM-DD 格式",
                    },
                  ]}
                >
                  <Input type="date" />
                </Form.Item>
              </div>
              <Form.Item
                name={[field.name, "url"]}
                label="目标链接（QQ 群可留空）"
                rules={[
                  {
                    validator: async (_, value) => {
                      const platform = form.getFieldValue([
                        "groups",
                        groupIndex,
                        "accounts",
                        field.name,
                        "platform",
                      ]);
                      if (platform === "QQ_GROUP") return;
                      if (!value) throw new Error("这个平台需要填写目标链接");
                      let url: URL;
                      try {
                        url = new URL(String(value));
                      } catch {
                        throw new Error("填写完整的 http 或 https 网址");
                      }
                      if (!["http:", "https:"].includes(url.protocol)) {
                        throw new Error("仅支持 http 或 https 链接");
                      }
                    },
                  },
                ]}
              >
                <Input
                  placeholder="普通账号填写 https://...；QQ 群无需填写"
                  inputMode="url"
                />
              </Form.Item>
              <Form.Item name={[field.name, "note"]} label="入口说明">
                <Input
                  placeholder="例如：应援会公告与一号链接"
                  maxLength={140}
                />
              </Form.Item>
              <div className="support-admin-switches">
                <Form.Item
                  name={[field.name, "isPrimary"]}
                  label="一号链接"
                  valuePropName="checked"
                >
                  <Switch checkedChildren="是" unCheckedChildren="否" />
                </Form.Item>
                <Form.Item
                  name={[field.name, "enabled"]}
                  label="前台显示"
                  valuePropName="checked"
                >
                  <Switch checkedChildren="显示" unCheckedChildren="停用" />
                </Form.Item>
              </div>
              <Form.Item
                name={[field.name, "id"]}
                hidden
                rules={[{ required: true }]}
              >
                <Input />
              </Form.Item>
            </div>
          ))}
        </div>
      )}
    </Form.List>
  );
}

export function SupportCenterSettings({
  initialValue,
}: {
  initialValue: SupportCenterConfig;
}) {
  const [form] = Form.useForm<SupportCenterConfig>();
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: async (values: SupportCenterConfig) => {
      const result = supportCenterSchema.safeParse(values);
      if (!result.success) {
        throw new Error(
          result.error.issues[0]?.message || "请检查应援中心配置",
        );
      }
      return adminFetch("/admin/settings/supportCenter", {
        method: "PUT",
        body: JSON.stringify({ value: result.data, isPublic: true }),
      });
    },
    onSuccess: () => {
      message.success("应援中心配置已发布");
      client.invalidateQueries({ queryKey: ["admin-settings"] });
    },
    onError: (error) => message.error(error.message),
  });

  return (
    <Card
      title="应援中心页面配置"
      className="admin-settings-card support-admin-settings"
      extra={
        <Button href="/support" target="_blank">
          查看前台页面
        </Button>
      }
    >
      <Alert
        type="info"
        showIcon
        title="保存后公开页面立即读取新配置"
        description="这里维护常驻的页面文案、安全提示和两组媒体矩阵。公告与活动请在「内容与发布」中创建，使用「应援公告」或「活动公告」类型，并走提交、发布流程。"
        className="admin-alert"
      />
      <Form
        form={form}
        layout="vertical"
        initialValues={initialValue}
        onFinish={(values) => save.mutate(values)}
      >
        <div className="support-admin-copy">
          <div className="admin-form-row">
            <Form.Item
              name="eyebrow"
              label="页面眉题"
              rules={[{ required: true, message: "填写页面眉题" }]}
            >
              <Input />
            </Form.Item>
            <Form.Item
              name="title"
              label="页面主标题"
              rules={[{ required: true, message: "填写页面主标题" }]}
            >
              <Input />
            </Form.Item>
          </div>
          <Form.Item
            name="lead"
            label="页面导语"
            rules={[
              { required: true, message: "填写页面导语" },
              { min: 12, message: "导语至少 12 个字" },
            ]}
          >
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item
            name="notice"
            label="安全提示"
            rules={[
              { required: true, message: "填写安全提示" },
              { min: 12, message: "安全提示至少 12 个字" },
            ]}
          >
            <Input.TextArea rows={2} />
          </Form.Item>
          <div className="admin-form-row">
            <Form.Item
              name="primaryActionLabel"
              label="首屏主按钮文字"
              rules={[{ required: true, message: "填写主按钮文字" }]}
            >
              <Input maxLength={24} />
            </Form.Item>
          </div>
        </div>

        {groupMeta.map((group, groupIndex) => (
          <div className="support-admin-group" key={group.id}>
            <div className="support-admin-group-title">
              <span>{group.index}</span>
              <div>
                <strong>{group.label}</strong>
                <small>固定分组，名称和说明可修改，账号可排序或停用。</small>
              </div>
            </div>
            <div className="admin-form-row">
              <Form.Item
                name={["groups", groupIndex, "title"]}
                label="分组标题"
                rules={[{ required: true, message: "填写分组标题" }]}
              >
                <Input />
              </Form.Item>
              <Form.Item
                name={["groups", groupIndex, "description"]}
                label="分组说明"
                rules={[{ required: true, message: "填写分组说明" }]}
              >
                <Input />
              </Form.Item>
              <Form.Item
                name={["groups", groupIndex, "id"]}
                hidden
                rules={[{ required: true }]}
              >
                <Input />
              </Form.Item>
            </div>
            <AccountList groupIndex={groupIndex} groupTitle={group.label} />
          </div>
        ))}

        <div className="support-admin-save">
          <span>
            保存时会检查两组结构、网页协议、QQ 群号和必填字段；发布后可立即在前台生效。
          </span>
          <Button
            type="primary"
            htmlType="submit"
            icon={<SaveOutlined />}
            loading={save.isPending}
          >
            保存应援中心配置
          </Button>
        </div>
      </Form>
    </Card>
  );
}
