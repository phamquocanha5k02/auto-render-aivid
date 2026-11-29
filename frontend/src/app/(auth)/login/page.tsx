import { Suspense } from "react";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { LoginForm } from "@/components/auth/LoginForm";
import { Skeleton } from "@/components/ui/Skeleton";

export default function LoginPage() {
  return (
    <AuthSplitLayout
      title="Đăng nhập"
      subtitle="Truy cập bàn dựng video, theo dõi tiến độ trực tiếp và thư viện cá nhân."
    >
      <Suspense
        fallback={
          <div className="space-y-4">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </AuthSplitLayout>
  );
}
