import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatSignedCredits,
  isValidUuidFilter,
  mergeUniqueById,
  parseAdminAdjustInput,
} from "@/lib/credits-and-admin";

describe("credits-and-admin pure helpers", () => {
  it("formats signed credit amounts clearly for ledger display", () => {
    assert.equal(formatSignedCredits(130), "+130");
    assert.equal(formatSignedCredits(-10), "-10");
    assert.equal(formatSignedCredits(1250), "+1.250");
  });

  it("deduplicates cursor pages by id while preserving order", () => {
    const page1 = [{ id: "tx-3" }, { id: "tx-2" }];
    const page2 = [{ id: "tx-2" }, { id: "tx-1" }];
    assert.deepEqual(
      mergeUniqueById(page1, page2).map((x) => x.id),
      ["tx-3", "tx-2", "tx-1"],
    );
  });

  it("validates admin credit grant/deduct input and prevents negative resulting balance", () => {
    const validGrant = parseAdminAdjustInput({
      direction: "grant",
      rawAmount: "50",
      reason: "Cấp thêm gói dựng thử nghiệm",
      currentBalance: 120,
    });
    assert.equal(validGrant.ok, true);
    if (validGrant.ok) {
      assert.deepEqual(validGrant.payload, {
        amount: 50,
        reason: "Cấp thêm gói dựng thử nghiệm",
      });
    }

    const validDeduct = parseAdminAdjustInput({
      direction: "deduct",
      rawAmount: "40",
      reason: "Thu hồi cấp nhầm đợt trước",
      currentBalance: 120,
    });
    assert.equal(validDeduct.ok, true);
    if (validDeduct.ok) {
      assert.equal(validDeduct.payload.amount, -40);
    }

    const overdraft = parseAdminAdjustInput({
      direction: "deduct",
      rawAmount: "150",
      reason: "Thu hồi vượt quá số dư hiện có",
      currentBalance: 120,
    });
    assert.equal(overdraft.ok, false);

    const shortReason = parseAdminAdjustInput({
      direction: "grant",
      rawAmount: "10",
      reason: "ok",
      currentBalance: 120,
    });
    assert.equal(shortReason.ok, false);
  });

  it("validates optional UUID filter for admin job search", () => {
    assert.equal(isValidUuidFilter(""), true);
    assert.equal(
      isValidUuidFilter("11111111-1111-4111-8111-111111111111"),
      true,
    );
    assert.equal(isValidUuidFilter("not-a-uuid"), false);
  });
});
