"use client";
import type { Appearance } from "../../lib/appearance/model";
import BoardSharing from "./board-sharing";
import Workspace from "../workspace";
import type { BoardDocument } from "../../lib/board/model";
import { useSharedBoard } from "../../lib/collaboration/use-shared-board";

export default function SavedBoard({ id, title, document, canEdit, isOwner, account, appearance }: { appearance?:Appearance; id: string; title: string; document: BoardDocument; revision: number; canEdit: boolean; isOwner: boolean; account?: { displayName: string; email: string } }) {
  const live = useSharedBoard(id);
  return <Workspace appearance={appearance} initialDocument={document} identity={{ id, title }} account={account} live={live} sharePanel={<BoardSharing id={id} isOwner={isOwner} />}
    readOnly={!canEdit || !live.connected || !live.canEdit} remoteStatus={live.status} />;
}
