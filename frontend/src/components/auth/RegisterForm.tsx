"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ApiClientError } from "@/api/client";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { useAuth } from "@/hooks/useAuth";
import {
  MAX_EMAIL_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  validateRegisterInput,
} from "@/lib/validation";

export function RegisterForm() {
  const router = useRouter();
  const { register } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const validationError = validateRegisterInput(email, password);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("Mật khẩu xác nhận chưa trùng khớp.");
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await register({
        email: email.trim(),
        password,
      });
      toast.success("Đăng ký thành công! Vui lòng đăng nhập để tiếp tục.");
      router.push(`/login?registered=1&email=${encodeURIComponent(created.email)}`);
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
        setErrorMessage("Không thể tạo tài khoản lúc này. Vui lòng thử lại.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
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
          <Label htmlFor="register-email">Email</Label>
          <Input
            id="register-email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            enterKeyHint="next"
            maxLength={MAX_EMAIL_LENGTH}
            placeholder="ban@studio.vn"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isSubmitting}
            required
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="register-password">Mật khẩu</Label>
            <span className="font-mono text-xs text-[#64748b]">
              {password.length}/{MIN_PASSWORD_LENGTH}+ ký tự
            </span>
          </div>
          <Input
            id="register-password"
            type="password"
            autoComplete="new-password"
            enterKeyHint="next"
            minLength={MIN_PASSWORD_LENGTH}
            maxLength={MAX_PASSWORD_LENGTH}
            placeholder="Tối thiểu 12 ký tự"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={isSubmitting}
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="register-confirm-password">Xác nhận mật khẩu</Label>
          <Input
            id="register-confirm-password"
            type="password"
            autoComplete="new-password"
            enterKeyHint="done"
            maxLength={MAX_PASSWORD_LENGTH}
            placeholder="Nhập lại mật khẩu"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={isSubmitting}
            required
          />
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang tạo tài khoản…
            </>
          ) : (
            "Tạo tài khoản mới"
          )}
        </Button>
      </form>

      <p className="text-center text-sm text-[#94a3b8]">
        Đã có tài khoản?{" "}
        <Link
          href="/login"
          className="font-medium text-[#fbbf24] underline-offset-4 hover:underline"
        >
          Đăng nhập
        </Link>
      </p>
    </div>
  );
}
