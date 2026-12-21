import { describe, expect, it } from "vitest";
import { conversationTitle, messageBodySchema, telegramChatIdSchema, type ConversationSummary } from "@/lib/messaging";

const conversation: ConversationSummary = {
  conversation_id: "10000000-0000-4000-8000-000000000010",
  student_id: "10000000-0000-4000-8000-000000000001",
  parent_id: "20000000-0000-4000-8000-000000000001",
  kind: "teacher_parent",
  student_name: "Emma Smith",
  parent_name: "David Smith",
  last_message: null,
  last_message_at: null,
  unread_count: 0,
};

describe("private messaging rules", () => {
  it("keeps parent and student conversation titles distinct", () => {
    expect(conversationTitle(conversation)).toBe("David Smith · Emma Smith");
    expect(conversationTitle(conversation, "parent")).toBe("Teacher · Emma Smith");
    expect(conversationTitle({ ...conversation, kind: "teacher_student" }, "student")).toBe("Teacher");
    expect(conversationTitle({ ...conversation, kind: "teacher_student", parent_id: null, parent_name: null })).toBe("Emma Smith");
  });

  it("rejects empty chat messages", () => {
    expect(messageBodySchema.safeParse("   ").success).toBe(false);
  });

  it("rejects chat messages over 4000 characters", () => {
    expect(messageBodySchema.safeParse("x".repeat(4001)).success).toBe(false);
    expect(messageBodySchema.safeParse("x".repeat(4000)).success).toBe(true);
  });

  it("accepts only numeric Telegram chat IDs", () => {
    expect(telegramChatIdSchema.safeParse("123456789").success).toBe(true);
    expect(telegramChatIdSchema.safeParse("@teacher").success).toBe(false);
  });
});
