"use client";

import { InboxOutlined, SafetyCertificateOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Col, Form, Input, Row, Select, Tag, Upload, message } from "antd";
import type { UploadFile } from "antd";
import { useState } from "react";
import { adminFetch } from "@/lib/admin";

type Media = {
  id: string;
  filename: string;
  width: number;
  height: number;
  rightsStatus: string;
  rightsHolder: string;
  altText: string;
  credit: string;
  derivatives: Array<{ format: string; width: number; url: string }>;
};

export default function AdminMediaPage() {
  const [form] = Form.useForm();
  const [files, setFiles] = useState<UploadFile[]>([]);
  const client = useQueryClient();
  const list = useQuery({ queryKey: ["admin-media"], queryFn: () => adminFetch<Media[]>("/admin/media") });
  const upload = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      const file = files[0]?.originFileObj;
      if (!file) throw new Error("请选择一张图片");
      const formData = new FormData();
      formData.append("metadata", JSON.stringify(values));
      formData.append("file", file);
      return adminFetch<Media>("/admin/media", { method: "POST", body: formData });
    },
    onSuccess: () => {
      message.success("图片已去除元数据并生成多格式衍生图");
      form.resetFields();
      setFiles([]);
      client.invalidateQueries({ queryKey: ["admin-media"] });
    },
    onError: (error) => message.error(error.message),
  });
  return (
    <div>
      <div className="admin-page-head"><div><p>RIGHTS & MEDIA</p><h1>授权媒体库</h1><span>先登记授权，再上传。原图留在私有卷，公开端只读取去除 EXIF 的 AVIF / WebP / JPEG 衍生图。</span></div></div>
      <Alert type="warning" showIcon icon={<SafetyCertificateOutlined />} title="公开不等于授权" description="仅上传已明确允许本站托管的照片、返图或饭绘。授权范围、凭证位置和署名为必填项；素材处于待确认或已撤销状态时，发布校验会直接阻止上线。" className="admin-alert" />
      <Row gutter={[20, 20]}>
        <Col xs={24} xl={9}>
          <Card title="上传已授权素材">
            <Form form={form} layout="vertical" onFinish={(values) => upload.mutate(values)} initialValues={{ rightsStatus: "AUTHORIZED", tags: [] }}>
              <Form.Item label="图片文件" required><Upload.Dragger accept="image/jpeg,image/png,image/webp,image/avif" maxCount={1} beforeUpload={() => false} fileList={files} onChange={({ fileList }) => setFiles(fileList)}><p className="ant-upload-drag-icon"><InboxOutlined /></p><p>点击或拖入静态图片</p><p className="ant-upload-hint">最大 20 MB；GIF 动图与 SVG 不接受</p></Upload.Dragger></Form.Item>
              <Form.Item name="rightsStatus" label="授权状态" rules={[{ required: true }]}><Select options={[{ label: "已授权，可公开", value: "AUTHORIZED" }, { label: "待确认，不能发布", value: "PENDING" }, { label: "撤回授权", value: "REVOKED" }]} /></Form.Item>
              <Form.Item name="rightsHolder" label="权利人" rules={[{ required: true }]}><Input /></Form.Item>
              <Form.Item name="rightsScope" label="授权范围" rules={[{ required: true, min: 5 }]}><Input placeholder="例如：允许在本站公开展示与响应式裁切，不含再授权" /></Form.Item>
              <Form.Item name="rightsEvidence" label="授权凭证位置" rules={[{ required: true }]}><Input placeholder="内部归档编号或聊天记录索引，不会公开" /></Form.Item>
              <div className="admin-form-row"><Form.Item name="credit" label="公开署名" rules={[{ required: true }]}><Input /></Form.Item><Form.Item name="caption" label="说明"><Input /></Form.Item></div>
              <Form.Item name="altText" label="替代文本" rules={[{ required: true, min: 2 }]}><Input /></Form.Item>
              <Form.Item name="tags" label="标签"><Select mode="tags" /></Form.Item>
              <Button type="primary" htmlType="submit" block loading={upload.isPending}>登记授权并处理图片</Button>
            </Form>
          </Card>
        </Col>
        <Col xs={24} xl={15}>
          <Card title={`素材 ${list.data?.length || 0}`}>
            <div className="media-admin-grid">
              {(list.data || []).map((item) => {
                const image = item.derivatives.find((v) => v.format === "webp") || item.derivatives[0];
                return (
                  <article key={item.id}>
                    {image && <img src={image.url} alt={item.altText} loading="lazy" />}
                    <div><Tag color={item.rightsStatus === "AUTHORIZED" ? "success" : item.rightsStatus === "PENDING" ? "warning" : "error"}>{item.rightsStatus}</Tag><strong>{item.filename}</strong><small>{item.width} × {item.height} · {item.credit}</small><p>{item.altText}</p></div>
                  </article>
                );
              })}
            </div>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
