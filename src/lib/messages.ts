// Rules for messages on an application. No database imports.

export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_THREAD_SIZE = 200; // messages in one conversation

// Cleans and checks the text of a new message.
export function parseMessageText(body: Record<string, unknown>): { text?: string; error?: string } {
    const raw = typeof body.text === "string" ? body.text : "";
    const text = raw
        .replace(/\r\n?/g, "\n")
        // control characters other than a new line or a tab
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

    if (!text) return { error: "Please write a message first." };
    if (text.length > MAX_MESSAGE_LENGTH) {
        return { error: `Messages can be at most ${MAX_MESSAGE_LENGTH} characters.` };
    }
    return { text };
}