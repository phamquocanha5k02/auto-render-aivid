"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  adminGetUser,
  adminListCreditTransactions,
  adminListUsers,
  type AdminUser,
  type CreditTransaction,
} from "@/api/admin";
import { ApiClientError } from "@/api/client";
import { IdempotencyTracker } from "@/api/idempotency";
import { useAuth } from "@/hooks/useAuth";
import { triggerCreditBalanceRefresh } from "@/hooks/useCreditBalance";
import { describeCreateJobError } from "@/lib/create-job-flow";
import {
  type CreditAdjustDirection,
  mergeUniqueById,
  parseAdminAdjustInput,
  submitAdminCreditAdjustment,
} from "@/lib/credits-and-admin";

const USERS_PAGE_LIMIT = 15;
const USER_TX_PAGE_LIMIT = 10;

export interface SubmitAdjustParams {
  direction: CreditAdjustDirection;
  rawAmount: string;
  reason: string;
}

export interface UseAdminUsersResult {
  users: AdminUser[];
  nextUsersCursor: string | null;
  isLoadingUsers: boolean;
  isLoadingMoreUsers: boolean;
  usersError: string | null;
  selectedUser: AdminUser | null;
  userTransactions: CreditTransaction[];
  nextUserTxCursor: string | null;
  isLoadingInspector: boolean;
  isLoadingMoreUserTx: boolean;
  inspectorError: string | null;
  isSubmittingAdjust: boolean;
  adjustError: string | null;
  reloadUsers: () => Promise<void>;
  loadMoreUsers: () => Promise<void>;
  selectUser: (userId: string) => Promise<void>;
  loadMoreUserTransactions: () => Promise<void>;
  submitAdjustment: (params: SubmitAdjustParams) => Promise<boolean>;
  clearAdjustError: () => void;
}

export function useAdminUsers(): UseAdminUsersResult {
  const { user: currentAuthUser } = useAuth();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [nextUsersCursor, setNextUsersCursor] = useState<string | null>(null);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [isLoadingMoreUsers, setIsLoadingMoreUsers] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);

  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [userTransactions, setUserTransactions] = useState<CreditTransaction[]>([]);
  const [nextUserTxCursor, setNextUserTxCursor] = useState<string | null>(null);
  const [isLoadingInspector, setIsLoadingInspector] = useState(false);
  const [isLoadingMoreUserTx, setIsLoadingMoreUserTx] = useState(false);
  const [inspectorError, setInspectorError] = useState<string | null>(null);

  const [isSubmittingAdjust, setIsSubmittingAdjust] = useState(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);

  const usersSeqRef = useRef(0);
  const inspectorSeqRef = useRef(0);
  const adjustTrackerRef = useRef<IdempotencyTracker>(new IdempotencyTracker());

  const selectUser = useCallback(async (userId: string) => {
    const seq = ++inspectorSeqRef.current;
    setIsLoadingInspector(true);
    setInspectorError(null);
    setAdjustError(null);
    adjustTrackerRef.current.clear();

    try {
      const [freshUser, txPage] = await Promise.all([
        adminGetUser(userId),
        adminListCreditTransactions(userId, { limit: USER_TX_PAGE_LIMIT }),
      ]);
      if (seq !== inspectorSeqRef.current) return;

      setSelectedUser(freshUser);
      setUserTransactions(txPage.items);
      setNextUserTxCursor(txPage.next_cursor);
      setUsers((prev) =>
        prev.map((u) => (u.id === freshUser.id ? freshUser : u)),
      );
    } catch (err) {
      if (seq !== inspectorSeqRef.current) return;
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Không tải được chi tiết tài khoản.";
      setInspectorError(msg);
    } finally {
      if (seq === inspectorSeqRef.current) {
        setIsLoadingInspector(false);
      }
    }
  }, []);

  const reloadUsers = useCallback(async () => {
    const seq = ++usersSeqRef.current;
    setIsLoadingUsers(true);
    setUsersError(null);

    try {
      const page = await adminListUsers({ limit: USERS_PAGE_LIMIT });
      if (seq !== usersSeqRef.current) return;
      setUsers(page.items);
      setNextUsersCursor(page.next_cursor);

      if (page.items.length > 0 && !selectedUser) {
        void selectUser(page.items[0]!.id);
      }
    } catch (err) {
      if (seq !== usersSeqRef.current) return;
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Không tải được danh sách người dùng.";
      setUsersError(msg);
    } finally {
      if (seq === usersSeqRef.current) {
        setIsLoadingUsers(false);
      }
    }
  }, [selectUser, selectedUser]);

  useEffect(() => {
    void reloadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadMoreUsers = useCallback(async () => {
    if (!nextUsersCursor || isLoadingUsers || isLoadingMoreUsers) return;
    const seq = usersSeqRef.current;
    setIsLoadingMoreUsers(true);
    setUsersError(null);

    try {
      const page = await adminListUsers({
        limit: USERS_PAGE_LIMIT,
        cursor: nextUsersCursor,
      });
      if (seq !== usersSeqRef.current) return;
      setUsers((prev) => mergeUniqueById(prev, page.items));
      setNextUsersCursor(page.next_cursor);
    } catch (err) {
      if (seq !== usersSeqRef.current) return;
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Không tải thêm được danh sách người dùng.";
      setUsersError(msg);
    } finally {
      if (seq === usersSeqRef.current) {
        setIsLoadingMoreUsers(false);
      }
    }
  }, [isLoadingMoreUsers, isLoadingUsers, nextUsersCursor]);

  const loadMoreUserTransactions = useCallback(async () => {
    if (
      !selectedUser ||
      !nextUserTxCursor ||
      isLoadingInspector ||
      isLoadingMoreUserTx
    ) {
      return;
    }
    const seq = inspectorSeqRef.current;
    setIsLoadingMoreUserTx(true);

    try {
      const page = await adminListCreditTransactions(selectedUser.id, {
        limit: USER_TX_PAGE_LIMIT,
        cursor: nextUserTxCursor,
      });
      if (seq !== inspectorSeqRef.current) return;
      setUserTransactions((prev) => mergeUniqueById(prev, page.items));
      setNextUserTxCursor(page.next_cursor);
    } catch (err) {
      if (seq !== inspectorSeqRef.current) return;
      const info = describeCreateJobError(err);
      toast.error("Không tải thêm được lịch sử giao dịch", {
        description: info.detail,
      });
    } finally {
      if (seq === inspectorSeqRef.current) {
        setIsLoadingMoreUserTx(false);
      }
    }
  }, [
    isLoadingInspector,
    isLoadingMoreUserTx,
    nextUserTxCursor,
    selectedUser,
  ]);

  const submitAdjustment = useCallback(
    async (params: SubmitAdjustParams): Promise<boolean> => {
      if (!selectedUser || isSubmittingAdjust) return false;

      const parsed = parseAdminAdjustInput({
        direction: params.direction,
        rawAmount: params.rawAmount,
        reason: params.reason,
        currentBalance: selectedUser.credits_balance,
      });

      if (!parsed.ok) {
        setAdjustError(parsed.error);
        return false;
      }

      setIsSubmittingAdjust(true);
      setAdjustError(null);

      try {
        const tx = await submitAdminCreditAdjustment(
          selectedUser.id,
          parsed.payload,
          adjustTrackerRef.current,
        );

        const updatedUser: AdminUser = {
          ...selectedUser,
          credits_balance: tx.balance_after,
        };
        setSelectedUser(updatedUser);
        setUsers((prev) =>
          prev.map((item) => (item.id === updatedUser.id ? updatedUser : item)),
        );
        setUserTransactions((prev) => mergeUniqueById([tx], prev));

        if (currentAuthUser?.id === updatedUser.id) {
          triggerCreditBalanceRefresh();
        }

        toast.success("Đã ghi nhận điều chỉnh credit", {
          description: `Số dư mới của ${updatedUser.email}: ${tx.balance_after} credits.`,
        });
        return true;
      } catch (err) {
        const info = describeCreateJobError(err);
        setAdjustError(info.detail);
        toast.error(info.title, { description: info.detail });
        return false;
      } finally {
        setIsSubmittingAdjust(false);
      }
    },
    [currentAuthUser?.id, isSubmittingAdjust, selectedUser],
  );

  const clearAdjustError = useCallback(() => {
    setAdjustError(null);
  }, []);

  return {
    users,
    nextUsersCursor,
    isLoadingUsers,
    isLoadingMoreUsers,
    usersError,
    selectedUser,
    userTransactions,
    nextUserTxCursor,
    isLoadingInspector,
    isLoadingMoreUserTx,
    inspectorError,
    isSubmittingAdjust,
    adjustError,
    reloadUsers,
    loadMoreUsers,
    selectUser,
    loadMoreUserTransactions,
    submitAdjustment,
    clearAdjustError,
  };
}
