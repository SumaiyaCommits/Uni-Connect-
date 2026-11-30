// Server-only: creates a notification for one person.
import type mongoose from "mongoose";
import Notification from "../models/Notification";
import { MAX_MESSAGE, MAX_TITLE, clip, safeLink } from "./notifications";

type NewNotification = {
    type: "application" | "booking" | "message" | "feedback" | "account";
    title: string;
    message: string;
    link?: string;
    // Do nothing if this person already has an unread notification of this type for this link.
    skipIfUnread?: boolean;
};

// A notification is a courtesy. If saving it fails, the action that caused it
// (an application, a booking...) must still succeed, so errors are only logged.
export async function notify(
    userId: string | mongoose.Types.ObjectId,
    notification: NewNotification
) {
    try {
        const link = safeLink(notification.link);

        if (
            notification.skipIfUnread &&
            link &&
            (await Notification.exists({ user: userId, type: notification.type, link, read: false }))
        ) {
            return;
        }

        await Notification.create({
            user: userId,
            type: notification.type,
            title: clip(notification.title, MAX_TITLE),
            message: clip(notification.message, MAX_MESSAGE),
            link,
        });
    } catch (error) {
        console.warn("Could not save a notification:", error);
    }
}