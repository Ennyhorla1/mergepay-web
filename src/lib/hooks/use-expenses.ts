"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "../api";
import { expenseCacheKeys, qk } from "../queries";
import { handleApiError } from "../error-handler";
import {
  buildOptimisticExpense,
  insertOptimisticExpense,
  removeOptimisticExpense,
  calculateOptimisticBalances,
  reverseOptimisticExpenseBalances,
} from "../optimistic";
import type {
  CreateExpenseRequest,
  Expense,
  BalancesResponse,
  User,
} from "../types";

export function useCreateExpense(groupId: string, currentUser?: User | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: CreateExpenseRequest) => api.createExpense(groupId, request),
    onMutate: async (newExpenseRequest) => {
      await queryClient.cancelQueries({ queryKey: expenseCacheKeys(groupId) });

      const expensesKey = qk.expenses(groupId);
      const balancesKey = qk.balances(groupId);

      const previousExpenses = queryClient.getQueryData(expensesKey);
      const previousBalances = queryClient.getQueryData<BalancesResponse>(balancesKey);

      const optimisticExpense = buildOptimisticExpense({
        groupId,
        request: newExpenseRequest,
        payer: currentUser ?? {
          id: "current-user",
          stellarPublicKey: "G1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ",
          displayName: "You",
          avatarUrl: null,
          createdAt: new Date().toISOString(),
        },
      });

      queryClient.setQueryData(expensesKey, (old: any) =>
        insertOptimisticExpense(old, optimisticExpense)
      );

      if (previousBalances && currentUser) {
        const updatedBalances = calculateOptimisticBalances(
          previousBalances,
          optimisticExpense,
          currentUser.id
        );
        queryClient.setQueryData(balancesKey, updatedBalances);
      }

      return { previousExpenses, previousBalances, expensesKey, balancesKey };
    },
    onError: (err, variables, context) => {
      if (context) {
        queryClient.setQueryData(context.expensesKey, context.previousExpenses);
        if (context.previousBalances) {
          queryClient.setQueryData(context.balancesKey, context.previousBalances);
        }
      }
      toast.error(handleApiError(err, "Failed to create expense"));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: expenseCacheKeys(groupId) });
    },
    onSuccess: () => {
      toast.success("Expense added successfully");
    },
  });
}

export function useDeleteExpense(groupId: string, currentUser?: User | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (expenseId: string) => api.deleteExpense(groupId, expenseId),
    onMutate: async (expenseId) => {
      await queryClient.cancelQueries({ queryKey: expenseCacheKeys(groupId) });

      const expensesKey = qk.expenses(groupId);
      const balancesKey = qk.balances(groupId);

      const previousExpenses = queryClient.getQueryData(expensesKey);
      const previousBalances = queryClient.getQueryData<BalancesResponse>(balancesKey);

      let targetExpense: Expense | undefined;
      if (previousExpenses && typeof previousExpenses === "object" && "expenses" in previousExpenses) {
        targetExpense = (previousExpenses as { expenses: Expense[] }).expenses.find(
          (e) => e.id === expenseId
        );
      }

      queryClient.setQueryData(expensesKey, (old: any) =>
        removeOptimisticExpense(old, expenseId)
      );

      if (previousBalances && targetExpense && currentUser) {
        const revertedBalances = reverseOptimisticExpenseBalances(
          previousBalances,
          targetExpense,
          currentUser.id
        );
        queryClient.setQueryData(balancesKey, revertedBalances);
      }

      return { previousExpenses, previousBalances, expensesKey, balancesKey, targetExpense };
    },
    onError: (err, variables, context) => {
      if (context) {
        queryClient.setQueryData(context.expensesKey, context.previousExpenses);
        if (context.previousBalances) {
          queryClient.setQueryData(context.balancesKey, context.previousBalances);
        }
      }
      toast.error(handleApiError(err, "Failed to delete expense"));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: expenseCacheKeys(groupId) });
    },
    onSuccess: () => {
      toast.success("Expense removed successfully");
    },
  });
}
