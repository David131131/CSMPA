import { boardKey } from "../pickem/identity.js";
import { localizedPage } from "./i18n.js";

export function sharedPicks(fragment) {
  if (!fragment.startsWith("#picks=")) return undefined;
  const match = /^#picks=1(?:\.[0-9]{1,8}){10}$/.exec(fragment);
  if (!match) return null;
  return fragment.slice(9).split(".").map(id => Number(id) || null);
}

export function sharedBracket(fragment) {
  if (!fragment.startsWith("#bracket=")) return undefined;
  if (!/^#bracket=1(?:\.[0-9]{1,8}){7}$/.test(fragment)) return null;
  return fragment.slice(11).split(".").map((id) => Number(id) || null);
}

export function shareUrl(board, picks) {
  const url = new URL(localizedPage(`pickem/${boardKey(board)}/`));
  if (board.usesMatrix && board.matrixMode === "replay") url.searchParams.set("odds", "matrix");
  const type = board.format === "playoffs" ? "bracket" : "picks";
  url.hash = type + "=1." + picks.map(id => id ?? 0).join(".");
  return url.href;
}

export function downloadPickFile(file, filename) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
