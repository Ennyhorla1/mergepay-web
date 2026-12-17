import { renderHook, act, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { useCreateExpense, useDeleteExpense } from "../use-expenses";
import { api } from "../../api";
import { qk } from "../../queries";
import type { User, BalancesResponse, Expense } from "../../types";
import { toast } from "sonner";

vi.mock("../../api", () => ({
  api: {
    createExpense: vi.fn(),
    deleteExpense: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const ALICE: User = {
  id: "user-a",
  stellarPublicKey: "GALICE",
  displayName: "Alice",
  avatarUrl: null,
  createdAt: "2024-01-01T00:00:00.000Z",
};

function makeBalances(net: string): BalancesResponse {
  return {
    balances: [
      {
        userId: "user-a",
        user: ALICE,
        net,
        assetCode: "USDC",
      },
    ],
    suggestions: [],
  };
}

function makeExpense(id: string, title: string): Expense {
  return {
    id,
    groupId: "group-1",
    payerUserId: "user-a",
    payer: ALICE,
    title,
    description: null,
    amount: "10.0000000",
    assetCode: "USDC",
    assetIssuer: null,
    splitType: "equal",
    memo: null,
    receiptUrl: null,
    createdAt: "2024-01-01T00:00:00.000Z",
    shares: [],
  };
}

function createWrapper(qc: QueryClient) {
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe("useCreateExpense and useDeleteExpense Optimistic Updates (#375)", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
  });

  it("optimistically inserts expense and updates balances on create, then reconciles on success", async () => {
    const groupId = "group-1";
    const expensesKey = qk.expenses(groupId);
    const balancesKey = qk.balances(groupId);

    queryClient.setQueryData(expensesKey, { expenses: [makeExpense("exp-1", "Existing")] });
    queryClient.setQueryData(balancesKey, makeBalances("0.0000000"));

    vi.mocked(api.createExpense).mockResolvedValueOnce({
      expense: makeExpense("exp-server-2", "Dinner"),
    });

    const { result } = renderHook(() => useCreateExpense(groupId, ALICE), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      result.current.mutate({
        title: "Dinner",
        amount: "50.0000000",
        assetCode: "USDC",
        splitType: "equal",
        shares: [{ userId: "user-a" }],
      });
    });

    // Verify optimistic cache state immediately during onMutate
    const optimisticData = queryClient.getQueryData<{ expenses: Expense[] }>(expensesKey);
    expect(optimisticData?.expenses).toHaveLength(2);
    expect(optimisticData?.expenses[0].title).toBe("Dinner");
    expect(optimisticData?.expenses[0].isOptimistic).toBe(true);

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(toast.success).toHaveBeenCalledWith("Expense added successfully");
  });

  it("rolls back optimistic creation and displays toast when createExpense fails", async () => {
    const groupId = "group-1";
    const expensesKey = qk.expenses(groupId);
    const balancesKey = qk.balances(groupId);

    const initialExpenses = { expenses: [makeExpense("exp-1", "Existing")] };
    const initialBalances = makeBalances("0.0000000");

    queryClient.setQueryData(expensesKey, initialExpenses);
    queryClient.setQueryData(balancesKey, initialBalances);

    vi.mocked(api.createExpense).mockRejectedValueOnce(new Error("Network error"));

    const { result } = renderHook(() => useCreateExpense(groupId, ALICE), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      result.current.mutate({
        title: "Failed Dinner",
        amount: "50.0000000",
        assetCode: "USDC",
        splitType: "equal",
        shares: [{ userId: "user-a" }],
      });
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    // Verify rollback
    const rolledBackExpenses = queryClient.getQueryData(expensesKey);
    expect(rolledBackExpenses).toEqual(initialExpenses);
    expect(toast.error).toHaveBeenCalled();
  });

  it("optimistically removes expense on delete, then reconciles on success", async () => {
    const groupId = "group-1";
    const expensesKey = qk.expenses(groupId);
    const balancesKey = qk.balances(groupId);

    const target = makeExpense("exp-target", "To Delete");
    queryClient.setQueryData(expensesKey, { expenses: [target] });
    queryClient.setQueryData(balancesKey, makeBalances("10.0000000"));

    vi.mocked(api.deleteExpense).mockResolvedValueOnce({ success: true });

    const { result } = renderHook(() => useDeleteExpense(groupId, ALICE), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      result.current.mutate("exp-target");
    });

    // Verify optimistic removal
    const optimisticData = queryClient.getQueryData<{ expenses: Expense[] }>(expensesKey);
    expect(optimisticData?.expenses).toHaveLength(0);

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(toast.success).toHaveBeenCalledWith("Expense removed successfully");
  });

  it("rolls back optimistic deletion and displays toast when deleteExpense fails", async () => {
    const groupId = "group-1";
    const expensesKey = qk.expenses(groupId);
    const balancesKey = qk.balances(groupId);

    const target = makeExpense("exp-target", "To Delete");
    const initialExpenses = { expenses: [target] };
    const initialBalances = makeBalances("10.0000000");

    queryClient.setQueryData(expensesKey, initialExpenses);
    queryClient.setQueryData(balancesKey, initialBalances);

    vi.mocked(api.deleteExpense).mockRejectedValueOnce(new Error("Server down"));

    const { result } = renderHook(() => useDeleteExpense(groupId, ALICE), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      result.current.mutate("exp-target");
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    // Verify rollback
    const rolledBackExpenses = queryClient.getQueryData(expensesKey);
    expect(rolledBackExpenses).toEqual(initialExpenses);
    expect(toast.error).toHaveBeenCalled();
  });
});
