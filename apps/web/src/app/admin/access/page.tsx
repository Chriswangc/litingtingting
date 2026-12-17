"use client";

import { CheckCircleOutlined, ClockCircleOutlined, LogoutOutlined, SafetyCertificateOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Form, Input, Result, Spin, Tag } from "antd";
import { useEffect, useState } from "react";
import { Lulu } from "@/components/Lulu";
import { accessFetch } from "@/lib/access";

type ApplicationState =
  | { state: "apply"; application: null }
  | { state: "pending"; application: { name: string; pocket48Id: string; submittedAt: string } | null }
  | { state: "rejected"; application: { name: string; pocket48Id: string; reason: string; reviewedAt: string } }
  | { state: "disabled"; application: null }
  | { state: "approved"; application: null };

export default function AccessRequestPage() {
  const [form] = Form.useForm<{ name: string; pocket48Id: string }>();
  const [error, setError] = useState("");
  const client = useQueryClient();
  const state = useQuery({
    queryKey: ["access-me"],
    queryFn: () => accessFetch<ApplicationState>("/access/me"),
    retry: false,
  });

  useEffect(() => {
    if (state.data?.state === "rejected" && state.data.application) {
      form.setFieldsValue({
        name: state.data.application.name,
        pocket48Id: state.data.application.pocket48Id,
      });
    }
  }, [form, state.data]);

  const submit = useMutation({
    mutationFn: (values: { name: string; pocket48Id: string }) =>
      accessFetch<ApplicationState>("/access/application", {
        method: "POST",
        body: JSON.stringify(values),
      }),
    onSuccess: (value) => {
      setError("");
      client.setQueryData(["access-me"], value);
    },
    onError: (value) => setError(value instanceof Error ? value.message : "提交失败"),
  });

  const logout = async () => {
    await accessFetch("/access/logout", { method: "POST" }).catch(() => undefined);
    window.location.replace("/admin/login");
  };

  if (state.isLoading) {
    return <div className="admin-loading"><Spin size="large" /></div>;
  }
  if (state.isError || !state.data) {
    return (
      <div className="access-page">
        <Card>
          <Result
            status="warning"
            title="申请验证已失效"
            subTitle="为保护后台信息，申请页面只在完成 QQ 验证后短暂开放。请重新使用 QQ 登录。"
            extra={<Button type="primary" href="/admin/login">重新使用 QQ 登录</Button>}
          />
        </Card>
      </div>
    );
  }

  const data = state.data;
  if (data.state === "pending") {
    return (
      <div className="access-page">
        <Card>
          <Result
            icon={<ClockCircleOutlined />}
            title="申请正在等待超级管理员审核"
            subTitle="批准后，需要再次使用 QQ 登录，服务器才会建立正式后台会话。当前页面不会自动获得后台权限。"
            extra={<Button icon={<LogoutOutlined />} onClick={logout}>退出申请页面</Button>}
          />
          {data.application && (
            <dl className="access-summary">
              <div><dt>姓名</dt><dd>{data.application.name}</dd></div>
              <div><dt>口袋 48 ID</dt><dd>{data.application.pocket48Id}</dd></div>
              <div><dt>提交时间</dt><dd>{new Date(data.application.submittedAt).toLocaleString("zh-CN")}</dd></div>
            </dl>
          )}
        </Card>
      </div>
    );
  }
  if (data.state === "disabled") {
    return (
      <div className="access-page">
        <Card>
          <Result
            status="403"
            title="这个账号已停用"
            subTitle="停用账号不能重新提交申请。请由超级管理员核对并恢复账号。"
            extra={<Button icon={<LogoutOutlined />} onClick={logout}>退出</Button>}
          />
        </Card>
      </div>
    );
  }
  if (data.state === "approved") {
    return (
      <div className="access-page">
        <Card>
          <Result
            status="success"
            icon={<CheckCircleOutlined />}
            title="账号已经批准"
            subTitle="请退出当前申请页面，再使用 QQ 登录一次。现有申请凭证不会升级为后台会话。"
            extra={<Button type="primary" href="/admin/login">重新验证 QQ</Button>}
          />
        </Card>
      </div>
    );
  }

  const rejected = data.state === "rejected" ? data.application : null;
  return (
    <div className="access-page access-page--form">
      <section className="access-story">
        <Lulu variant="walking" />
        <Tag color="gold">受限申请页面</Tag>
        <h1>先确认你是谁，<br />再开放工作台。</h1>
        <p>完成 QQ 身份验证只代表可以提出申请。超级管理员核对下方信息并批准后，你才能再次登录操作。</p>
      </section>
      <Card title={rejected ? "修改并重新提交" : "申请后台访问"} className="access-card">
        {rejected && (
          <Alert
            type="warning"
            showIcon
            title="上次申请未通过"
            description={rejected.reason}
          />
        )}
        {error && <Alert type="error" showIcon title={error} />}
        <Alert
          type="info"
          showIcon
          icon={<SafetyCertificateOutlined />}
          title="申请凭证不能访问后台"
          description="提交后只能查看审核状态。批准不会改变当前页面的权限，请在批准后退出并重新使用 QQ 登录。"
        />
        <Form
          form={form}
          layout="vertical"
          size="large"
          requiredMark={false}
          onFinish={(values) => submit.mutate(values)}
        >
          <Form.Item
            name="name"
            label="名字"
            rules={[
              { required: true, whitespace: true, message: "请填写名字" },
              { max: 80, message: "名字不能超过 80 个字符" },
            ]}
          >
            <Input autoComplete="name" maxLength={80} />
          </Form.Item>
          <Form.Item
            name="pocket48Id"
            label="口袋 48 ID"
            extra="用于超级管理员核对身份，不会作为登录名，也不会自动认领已有账号。"
            rules={[
              { required: true, whitespace: true, message: "请填写口袋 48 ID" },
              { max: 80, message: "口袋 48 ID 不能超过 80 个字符" },
            ]}
          >
            <Input maxLength={80} />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={submit.isPending}>
            {rejected ? "重新提交审核" : "提交审核"}
          </Button>
        </Form>
        <Button className="access-logout" type="text" icon={<LogoutOutlined />} onClick={logout}>
          退出申请页面
        </Button>
      </Card>
    </div>
  );
}
