import React from "react";
import { MessagesWorkspace } from "@components/support/MessagesWorkspace";

export default function LiveChat() {
  return (
    <div className="p-2 sm:p-4 w-full">
      <MessagesWorkspace mode="customer" />
    </div>
  );
}
