"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import type {
  AdminReportDTO,
  BlockedUserDTO,
  CreateReportInput,
  MessagesResponse,
  MyReportDTO,
  ReportAction,
  ReportActionResult,
  ReportStatus,
  UnblockResult,
  UserSummary,
} from "@hp1/shared";

import { getJson, sendJson } from "@/lib/api/client";

import { communityKeys } from "./community";
import { eventKeys } from "./events";

export const safetyKeys = {
  blocks: ["safety", "blocks"] as const,
  myReports: ["safety", "my-reports"] as const,
  admin: ["admin", "reports"] as const,
  adminList: (status: ReportStatus) => ["admin", "reports", status] as const,
};

/** Every cache a block can change: lists, event details, chat, polls, meze, community. */
const AFFECTED_BY_BLOCK: QueryKey[] = [
  eventKeys.lists,
  ["event"],
  ["chat"],
  ["polls"],
  ["contributions"],
  communityKeys.chronicles,
  communityKeys.wisdom,
  communityKeys.groups,
];

function refreshAfterBlock(qc: QueryClient) {
  for (const queryKey of AFFECTED_BY_BLOCK) void qc.invalidateQueries({ queryKey });
}

// ─── blocks ──────────────────────────────────────────────────────────────────

export function useBlocks() {
  return useQuery({ queryKey: safetyKeys.blocks, queryFn: () => getJson<BlockedUserDTO[]>("/api/blocks") });
}

/**
 * Blocks a user. Optimistic: the user joins the blocked list and their chat
 * messages leave every cached chat at once; the server's answer and a refetch
 * of feed, event and community queries follow.
 */
export function useBlockUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (user: UserSummary) => sendJson<BlockedUserDTO>("/api/blocks", "POST", { userId: user.id }),
    onMutate: async (user) => {
      await Promise.all([qc.cancelQueries({ queryKey: safetyKeys.blocks }), qc.cancelQueries({ queryKey: ["chat"] })]);
      const blocks = qc.getQueryData<BlockedUserDTO[]>(safetyKeys.blocks);
      const chats = qc.getQueriesData<MessagesResponse>({ queryKey: ["chat"] });
      if (blocks && !blocks.some((b) => b.id === user.id)) {
        const { id, nickname, avatarInitials, avatarColor, avatarUrl, roleId } = user;
        const entry = { id, nickname, avatarInitials, avatarColor, avatarUrl, roleId, blockedAt: new Date().toISOString() };
        qc.setQueryData<BlockedUserDTO[]>(safetyKeys.blocks, [entry, ...blocks]);
      }
      for (const [key, chat] of chats) {
        if (chat) qc.setQueryData<MessagesResponse>(key, { messages: chat.messages.filter((m) => m.sender?.id !== user.id) });
      }
      return { blocks, chats };
    },
    onError: (_err, _user, snapshot) => {
      if (!snapshot) return;
      qc.setQueryData(safetyKeys.blocks, snapshot.blocks);
      for (const [key, chat] of snapshot.chats) qc.setQueryData(key, chat);
    },
    onSuccess: (blocked) => {
      qc.setQueryData<BlockedUserDTO[]>(safetyKeys.blocks, (old) => old && [blocked, ...old.filter((b) => b.id !== blocked.id)]);
    },
    onSettled: () => refreshAfterBlock(qc),
  });
}

/** Unblocks a user (optimistic removal from the list). */
export function useUnblockUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => sendJson<UnblockResult>(`/api/blocks/${encodeURIComponent(userId)}`, "DELETE"),
    onMutate: async (userId) => {
      await qc.cancelQueries({ queryKey: safetyKeys.blocks });
      const blocks = qc.getQueryData<BlockedUserDTO[]>(safetyKeys.blocks);
      if (blocks) qc.setQueryData(safetyKeys.blocks, blocks.filter((b) => b.id !== userId));
      return { blocks };
    },
    onError: (_err, _id, snapshot) => qc.setQueryData(safetyKeys.blocks, snapshot?.blocks),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: safetyKeys.blocks });
      refreshAfterBlock(qc);
    },
  });
}

// ─── reports ─────────────────────────────────────────────────────────────────

export function useMyReports() {
  return useQuery({ queryKey: safetyKeys.myReports, queryFn: () => getJson<MyReportDTO[]>("/api/me/reports") });
}

export function useReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateReportInput) => sendJson<MyReportDTO>("/api/reports", "POST", input),
    onSuccess: (report) => {
      qc.setQueryData<MyReportDTO[]>(safetyKeys.myReports, (old) => old && [report, ...old.filter((r) => r.id !== report.id)]);
    },
  });
}

// ─── admin ───────────────────────────────────────────────────────────────────

export function useAdminReports(status: ReportStatus) {
  return useQuery({
    queryKey: safetyKeys.adminList(status),
    queryFn: () => getJson<AdminReportDTO[]>(`/api/admin/reports?status=${status}`),
  });
}

/**
 * Hide or dismiss. Optimistic: the report leaves the open queue (with `hide`,
 * every open report on the same target leaves with it); rolled back on error.
 */
export function useReportAction() {
  const qc = useQueryClient();
  const open = safetyKeys.adminList("open");
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: ReportAction }) =>
      sendJson<ReportActionResult>(`/api/admin/reports/${encodeURIComponent(id)}`, "POST", { action }),
    onMutate: async ({ id, action }) => {
      await qc.cancelQueries({ queryKey: open });
      const previous = qc.getQueryData<AdminReportDTO[]>(open);
      const target = previous?.find((r) => r.id === id);
      if (previous && target) {
        const closes = (r: AdminReportDTO) =>
          r.id === id || (action === "hide" && r.targetType === target.targetType && r.targetId === target.targetId);
        qc.setQueryData(open, previous.filter((r) => !closes(r)));
      }
      return { previous };
    },
    onError: (_err, _vars, snapshot) => qc.setQueryData(open, snapshot?.previous),
    onSettled: () => void qc.invalidateQueries({ queryKey: safetyKeys.admin }),
  });
}
