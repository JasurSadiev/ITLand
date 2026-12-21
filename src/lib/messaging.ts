import { z } from "zod";

export const messageBodySchema = z.string().trim().min(1, "Write a message first").max(4000, "Messages can contain up to 4000 characters");
export const telegramChatIdSchema = z.string().trim().regex(/^[0-9]{1,20}$/, "Enter the numeric chat ID provided by the bot");

export type ConversationSummary = {
  conversation_id: string;
  student_id: string;
  parent_id: string | null;
  kind: "teacher_parent" | "teacher_student";
  student_name: string;
  parent_name: string | null;
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
};

export type ChatMessage = {
  message_id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  created_at: string;
};

export function conversationTitle(conversation: ConversationSummary, role?: "admin" | "parent" | "student" | null) {
  if (role === "parent") return `Teacher · ${conversation.student_name}`;
  if (role === "student") return "Teacher";
  return conversation.kind === "teacher_parent"
    ? `${conversation.parent_name ?? "Parent"} · ${conversation.student_name}`
    : conversation.student_name;
}
