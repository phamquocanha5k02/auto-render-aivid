"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  describeCreateJobError,
  uploadImageWithPresign,
} from "@/lib/create-job-flow";
import { validateImageFileMeta } from "@/lib/validation";

export type ImageUploadPhase =
  | "idle"
  | "presigning_uploading"
  | "uploaded"
  | "error";

export interface SelectedImageMeta {
  file: File;
  name: string;
  sizeBytes: number;
  contentType: string;
  previewUrl: string;
}

export interface UseImageUploadResult {
  phase: ImageUploadPhase;
  selected: SelectedImageMeta | null;
  objectKey: string | null;
  errorMessage: string | null;
  selectAndUploadFile: (file: File) => Promise<void>;
  retryUpload: () => Promise<void>;
  clearImage: () => void;
}

export function useImageUpload(): UseImageUploadResult {
  const [phase, setPhase] = useState<ImageUploadPhase>("idle");
  const [selected, setSelected] = useState<SelectedImageMeta | null>(null);
  const [objectKey, setObjectKey] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const revokePreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      revokePreview();
    };
  }, [revokePreview]);

  const runUpload = useCallback(async (file: File) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setPhase("presigning_uploading");
    setObjectKey(null);
    setErrorMessage(null);

    try {
      const uploaded = await uploadImageWithPresign({
        blob: file,
        contentType: file.type,
        sizeBytes: file.size,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      setObjectKey(uploaded.objectKey);
      setPhase("uploaded");
      toast.success("Đã tải ảnh đầu vào lên kho lưu trữ riêng tư.");
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === "AbortError") return;

      const presentation = describeCreateJobError(err);
      setPhase("error");
      setObjectKey(null);
      setErrorMessage(presentation.detail);
      toast.error(presentation.title, {
        description: presentation.detail,
      });
    }
  }, []);

  const selectAndUploadFile = useCallback(
    async (file: File) => {
      const clientErr = validateImageFileMeta(file.type, file.size);
      if (clientErr) {
        abortRef.current?.abort();
        revokePreview();
        setSelected(null);
        setObjectKey(null);
        setPhase("error");
        setErrorMessage(clientErr);
        toast.error("Tệp ảnh không hợp lệ", { description: clientErr });
        return;
      }

      revokePreview();
      const previewUrl = URL.createObjectURL(file);
      previewUrlRef.current = previewUrl;
      setSelected({
        file,
        name: file.name,
        sizeBytes: file.size,
        contentType: file.type,
        previewUrl,
      });

      await runUpload(file);
    },
    [revokePreview, runUpload],
  );

  const retryUpload = useCallback(async () => {
    if (!selected) return;
    await runUpload(selected.file);
  }, [runUpload, selected]);

  const clearImage = useCallback(() => {
    abortRef.current?.abort();
    revokePreview();
    setSelected(null);
    setObjectKey(null);
    setErrorMessage(null);
    setPhase("idle");
  }, [revokePreview]);

  return {
    phase,
    selected,
    objectKey,
    errorMessage,
    selectAndUploadFile,
    retryUpload,
    clearImage,
  };
}
