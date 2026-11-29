import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { RegisterForm } from "@/components/auth/RegisterForm";

export default function RegisterPage() {
  return (
    <AuthSplitLayout
      title="Tạo tài khoản Studio"
      subtitle="Đăng ký bằng email và mật khẩu từ 12 ký tự để bắt đầu dựng video."
    >
      <RegisterForm />
    </AuthSplitLayout>
  );
}
