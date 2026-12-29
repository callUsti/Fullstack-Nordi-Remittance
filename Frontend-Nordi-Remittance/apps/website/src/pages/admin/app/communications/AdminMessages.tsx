import React from "react";
import { MessagesWorkspace } from "@components/support/MessagesWorkspace";

export default function AdminMessages() {
  return (
    <div className="p-2 sm:p-4 w-full">
      <MessagesWorkspace mode="admin" />
    </div>
  );
}
