"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ApiClientError } from "@/api/client";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { useAuth } from "@/hooks/useAuth";
import { validateLoginInput } from "@/lib/validation";

const IS_MOCK_MODE = process.env.NEXT_PUBLIC_USE_MOCK === "true";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();

  const prefilledEmail = searchParams.get("email") ?? "";
  const justRegistered = searchParams.get("registered") === "1";

  const [email, setEmail] = useState(prefilledEmail);
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const validationError = validateLoginInput(email, password);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await login({
        email: email.trim(),
        password,
      });
      toast.success(`Chào mừng trở lại, ${user.email}`);
      router.replace("/create");
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 429 && err.retryAfterSeconds) {
          setErrorMessage(
            `${err.message} Vui lòng chờ ${err.retryAfterSeconds} giây trước khi thử lại.`,
          );
        } else {
          setErrorMessage(err.message);
        }
      } else {
        setErrorMessage("Đăng nhập thất bại. Vui lòng thử lại.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function fillMockAccount(mockEmail: string, mockPassword: string) {
    setEmail(mockEmail);
    setPassword(mockPassword);
    setErrorMessage(null);
  }

  return (
    <div className="space-y-6">
      {justRegistered && (
        <div
          role="status"
          className="rounded-lg border border-[#10b981]/35 bg-[#10b981]/10 px-3.5 py-3 text-sm text-[#6ee7b7]"
        >
          Tài khoản đã được tạo thành công. Hãy nhập mật khẩu để vào phòng dựng.
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-[#f43f5e]/40 bg-[#f43f5e]/10 px-3.5 py-3 text-sm text-[#fda4af]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="login-email">Email</Label>
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            enterKeyHint="next"
            maxLength={320}
            placeholder="ban@studio.vn"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isSubmitting}
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="login-password">Mật khẩu</Label>
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            enterKeyHint="go"
            placeholder="Nhập mật khẩu của bạn"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={isSubmitting}
            required
          />
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang xác thực…
            </>
          ) : (
            "Đăng nhập vào phòng dựng"
          )}
        </Button>
      </form>

      {IS_MOCK_MODE && (
        <div className="rounded-xl border border-[#222736] bg-[#11131a] p-3.5">
          <p className="text-xs font-medium text-[#cbd5e1]">
            Tài khoản mẫu (chế độ Mock độc lập)
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => fillMockAccount("demo@studio.local", "studio-demo-1234")}
            >
              Điền User mẫu
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => fillMockAccount("admin@studio.local", "studio-admin-1234")}
            >
              Điền Admin mẫu
            </Button>
          </div>
        </div>
      )}

      <p className="text-center text-sm text-[#94a3b8]">
        Chưa có tài khoản?{" "}
        <Link
          href="/register"
          className="font-medium text-[#fbbf24] underline-offset-4 hover:underline"
        >
          Tạo tài khoản mới
        </Link>
      </p>
    </div>
  );
}
