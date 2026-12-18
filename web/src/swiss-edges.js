// Each edge joins the current record to the record after a win or loss.
export const roundEdges = [
  ["0-0", "1-0", "0-1"],
  ["1-0", "2-0", "1-1"],
  ["0-1", "1-1", "0-2"],
  ["2-0", "unbeaten", "2-1"],
  ["1-1", "2-1", "1-2"],
  ["0-2", "1-2", "winless"],
  ["2-1", "advance", "2-2"],
  ["1-2", "2-2"],
  ["2-2", "advance"],
];
